"""Two-line zone bidirectional counting state machine with tolerance buffers."""

from dataclasses import dataclass
import math
from typing import Literal

InDirection = Literal["A_TO_B", "B_TO_A"]
ZoneState = Literal["OUTSIDE", "CROSSED_A", "CROSSED_B"]


@dataclass(frozen=True)
class LineSegment:
    p1: tuple[float, float]
    p2: tuple[float, float]

    def __post_init__(self) -> None:
        length = math.hypot(self.p2[0] - self.p1[0], self.p2[1] - self.p1[1])
        if length < 1.0:
            raise ValueError("Line endpoints must be distinct.")

    @property
    def dx(self) -> float:
        return self.p2[0] - self.p1[0]

    @property
    def dy(self) -> float:
        return self.p2[1] - self.p1[1]

    @property
    def length(self) -> float:
        return math.hypot(self.dx, self.dy)

    def signed_distance(self, pos: tuple[float, float]) -> float:
        """Signed perpendicular distance from pos to directed line p1 -> p2."""
        cross = self.dx * (pos[1] - self.p1[1]) - self.dy * (pos[0] - self.p1[0])
        return cross / self.length


@dataclass(frozen=True)
class CrossingEvent:
    frame_idx: int
    timestamp_sec: float
    track_id: int
    direction: str  # "IN" or "OUT"


@dataclass
class _LineTrackMemory:
    confirmed_side: int | None = None
    confirmed_pos: tuple[float, float] | None = None


@dataclass
class _TrackState:
    zone_state: ZoneState
    line_a: _LineTrackMemory
    line_b: _LineTrackMemory
    last_seen_frame: int
    last_note: str = ""


def _segment_intersection_t(
    a1: tuple[float, float],
    a2: tuple[float, float],
    b1: tuple[float, float],
    b2: tuple[float, float],
) -> float | None:
    """Return parameter t in [0, 1] along a1->a2 where it intersects b1-b2, else None."""
    rx, ry = a2[0] - a1[0], a2[1] - a1[1]
    sx, sy = b2[0] - b1[0], b2[1] - b1[1]
    denom = rx * sy - ry * sx
    if abs(denom) < 1e-9:
        return None

    qpx, qpy = b1[0] - a1[0], b1[1] - a1[1]
    t = (qpx * sy - qpy * sx) / denom
    u = (qpx * ry - qpy * rx) / denom
    if 0.0 <= t <= 1.0 and 0.0 <= u <= 1.0:
        return t
    return None


class ZoneCounter:
    """Count completed crossings through a two-line virtual zone (Line A & Line B)."""

    def __init__(
        self,
        line_a: LineSegment,
        line_b: LineSegment,
        in_direction: InDirection = "A_TO_B",
        tolerance_px: float = 10.0,
        max_missing_frames: int = 30,
    ) -> None:
        self.line_a = line_a
        self.line_b = line_b
        self.in_direction: InDirection = in_direction
        self.tolerance_px = max(0.0, float(tolerance_px))
        self.max_missing_frames = max(1, int(max_missing_frames))

        self.in_count = 0
        self.out_count = 0
        self.events: list[CrossingEvent] = []
        self.turnback_count = 0
        self.debug_logs: list[str] = []
        self._tracks: dict[int, _TrackState] = {}

    def get_track_state(self, track_id: int) -> ZoneState:
        """Return the current crossing state for a track ID."""
        state = self._tracks.get(track_id)
        return state.zone_state if state is not None else "OUTSIDE"

    def get_track_note(self, track_id: int) -> str:
        """Return the latest diagnostic note for a track ID."""
        state = self._tracks.get(track_id)
        return state.last_note if state is not None else ""

    def _check_line_crossing(
        self,
        mem: _LineTrackMemory,
        line: LineSegment,
        pos: tuple[float, float],
        track_id: int,
        line_name: str,
        timestamp_sec: float,
    ) -> float | None:
        """Update line side memory with tolerance buffer; return t if line was crossed."""
        dist = line.signed_distance(pos)

        # Inside tolerance buffer: do not update confirmed side or trigger crossing
        if abs(dist) < self.tolerance_px:
            return None

        curr_side = 1 if dist > 0 else -1
        if mem.confirmed_side is None:
            mem.confirmed_side = curr_side
            mem.confirmed_pos = pos
            return None

        if curr_side == mem.confirmed_side:
            mem.confirmed_pos = pos
            return None

        # Side changed beyond tolerance buffer; verify finite segment intersection
        prev_pos = mem.confirmed_pos or pos
        t = _segment_intersection_t(prev_pos, pos, line.p1, line.p2)
        mem.confirmed_side = curr_side
        mem.confirmed_pos = pos
        if t is None:
            self.debug_logs.append(
                f"t={timestamp_sec}s ID {track_id}: side flip at Line {line_name} rejected (outside segment)"
            )
        return t

    def _apply_crossing(
        self,
        track_id: int,
        state: _TrackState,
        crossed_line: Literal["A", "B"],
        frame_idx: int,
        timestamp_sec: float,
    ) -> CrossingEvent | None:
        """Advance the per-ID crossing state machine and emit an event on completion."""
        if crossed_line == "A":
            if state.zone_state == "OUTSIDE":
                state.zone_state = "CROSSED_A"
                state.last_note = "entered via A"
                return None
            if state.zone_state == "CROSSED_A":
                state.zone_state = "OUTSIDE"
                self.turnback_count += 1
                state.last_note = "turnback at A"
                self.debug_logs.append(
                    f"t={timestamp_sec}s ID {track_id}: turnback at Line A (not counted)"
                )
                return None
            # state.zone_state == "CROSSED_B" -> completed B -> A
            direction = "OUT" if self.in_direction == "A_TO_B" else "IN"
            state.zone_state = "OUTSIDE"
        else:  # crossed_line == "B"
            if state.zone_state == "OUTSIDE":
                state.zone_state = "CROSSED_B"
                state.last_note = "entered via B"
                return None
            if state.zone_state == "CROSSED_B":
                state.zone_state = "OUTSIDE"
                self.turnback_count += 1
                state.last_note = "turnback at B"
                self.debug_logs.append(
                    f"t={timestamp_sec}s ID {track_id}: turnback at Line B (not counted)"
                )
                return None
            # state.zone_state == "CROSSED_A" -> completed A -> B
            direction = "IN" if self.in_direction == "A_TO_B" else "OUT"
            state.zone_state = "OUTSIDE"

        if direction == "IN":
            self.in_count += 1
        else:
            self.out_count += 1

        state.last_note = f"counted {direction}"
        event = CrossingEvent(
            frame_idx=frame_idx,
            timestamp_sec=timestamp_sec,
            track_id=track_id,
            direction=direction,
        )
        self.events.append(event)
        self.debug_logs.append(
            f"t={timestamp_sec}s ID {track_id}: completed {direction}"
        )
        return event

    def update(
        self,
        detections: list,
        frame_idx: int,
        fps: float = 30.0,
    ) -> list[CrossingEvent]:
        """Update per-ID zone states for one frame and return any completed crossing events."""
        new_events: list[CrossingEvent] = []
        timestamp_sec = round(frame_idx / fps, 3) if fps > 0 else 0.0

        for det in detections:
            track_id = det.track_id
            pos = det.anchor

            state = self._tracks.get(track_id)
            if state is None:
                state = _TrackState(
                    zone_state="OUTSIDE",
                    line_a=_LineTrackMemory(),
                    line_b=_LineTrackMemory(),
                    last_seen_frame=frame_idx,
                )
                self._tracks[track_id] = state
            else:
                state.last_seen_frame = frame_idx

            t_a = self._check_line_crossing(
                state.line_a, self.line_a, pos, track_id, "A", timestamp_sec
            )
            t_b = self._check_line_crossing(
                state.line_b, self.line_b, pos, track_id, "B", timestamp_sec
            )

            crossings: list[tuple[float, Literal["A", "B"]]] = []
            if t_a is not None:
                crossings.append((t_a, "A"))
            if t_b is not None:
                crossings.append((t_b, "B"))

            # Order crossings chronologically if a fast track crosses both lines in one frame
            crossings.sort(key=lambda item: item[0])
            for _, line_name in crossings:
                ev = self._apply_crossing(
                    track_id=track_id,
                    state=state,
                    crossed_line=line_name,
                    frame_idx=frame_idx,
                    timestamp_sec=timestamp_sec,
                )
                if ev is not None:
                    new_events.append(ev)

        # Clean up stale IDs beyond the occlusion grace window
        stale_ids = [
            tid
            for tid, st in self._tracks.items()
            if frame_idx - st.last_seen_frame > self.max_missing_frames
        ]
        for tid in stale_ids:
            del self._tracks[tid]

        return new_events
