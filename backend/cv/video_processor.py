"""Video frame extraction and annotated MP4 rendering."""

from dataclasses import asdict, dataclass
import base64
import logging
from pathlib import Path
import subprocess
import time
import cv2

from cv.counter import InDirection, LineSegment, ZoneCounter
from cv.detector_tracker import AnchorMode, PersonDetectorTracker, TrackedPerson

logger = logging.getLogger("uvicorn.error")


@dataclass
class VideoInfo:
    width: int
    height: int
    fps: float
    frame_count: int
    duration_sec: float
    preview_image: str


@dataclass
class ProcessResult:
    output_path: Path
    in_count: int
    out_count: int
    turnback_count: int
    events: list[dict]
    debug_logs: list[str]
    processing_time_sec: float
    frame_count: int
    fps: float
    anchor_mode: str
    tolerance_px: float


def extract_video_info_and_preview(video_path: Path) -> VideoInfo:
    """Read video metadata with OpenCV and extract a representative JPEG preview frame."""
    cap = cv2.VideoCapture(str(video_path))
    if not cap.isOpened():
        raise ValueError("Unable to open the uploaded MP4 file.")

    try:
        width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
        height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
        fps = float(cap.get(cv2.CAP_PROP_FPS))
        frame_count = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))

        if width <= 0 or height <= 0 or fps <= 0 or frame_count <= 0:
            raise ValueError("Invalid video stream: missing frames or FPS metadata.")

        duration_sec = round(frame_count / fps, 2)

        target_frame = min(max(0, int(frame_count * 0.1)), frame_count - 1)
        cap.set(cv2.CAP_PROP_POS_FRAMES, target_frame)
        ok, frame = cap.read()
        if not ok or frame is None:
            cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
            ok, frame = cap.read()

        if not ok or frame is None:
            raise ValueError("Could not read a representative frame from the video.")

        ok_enc, buffer = cv2.imencode(".jpg", frame, [int(cv2.IMWRITE_JPEG_QUALITY), 88])
        if not ok_enc:
            raise ValueError("Failed to encode preview frame as JPEG.")

        b64 = base64.b64encode(buffer.tobytes()).decode("ascii")
        preview_image = f"data:image/jpeg;base64,{b64}"

        return VideoInfo(
            width=width,
            height=height,
            fps=round(fps, 2),
            frame_count=frame_count,
            duration_sec=duration_sec,
            preview_image=preview_image,
        )
    finally:
        cap.release()


def _create_video_writer(output_path: Path, fps: float, size: tuple[int, int]) -> cv2.VideoWriter:
    """Create an MP4 VideoWriter, preferring H.264 (avc1) for browser playback."""
    for codec in ("avc1", "mp4v"):
        fourcc = cv2.VideoWriter_fourcc(*codec)
        writer = cv2.VideoWriter(str(output_path), fourcc, fps, size)
        if writer.isOpened():
            return writer
        writer.release()
    raise RuntimeError("Failed to initialize OpenCV VideoWriter for MP4 output.")


def _convert_to_browser_compatible_mp4(output_path: Path) -> None:
    """Convert the generated MP4 into browser-compatible H.264."""
    converted_path = output_path.with_name(f"{output_path.stem}_converted.mp4")
    try:
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-i",
                str(output_path),
                "-c:v",
                "libx264",
                "-pix_fmt",
                "yuv420p",
                "-movflags",
                "+faststart",
                "-an",
                str(converted_path),
            ],
            check=True,
            capture_output=True,
            text=True,
        )
        if not converted_path.exists() or converted_path.stat().st_size == 0:
            raise RuntimeError("FFmpeg produced an empty video.")
        converted_path.replace(output_path)
    except Exception:
        converted_path.unlink(missing_ok=True)
        raise


def _scale_line(
    norm_line: tuple[tuple[float, float], tuple[float, float]],
    width: int,
    height: int,
) -> LineSegment:
    """Scale normalized [0, 1] line coordinates to original frame pixel dimensions."""
    (nx1, ny1), (nx2, ny2) = norm_line
    return LineSegment(
        p1=(nx1 * width, ny1 * height),
        p2=(nx2 * width, ny2 * height),
    )


def _draw_line_with_tolerance(
    frame,
    line: LineSegment,
    tolerance_px: float,
    color: tuple[int, int, int],
    label: str,
) -> None:
    """Draw a counting line, its label, and its ±tolerance_px boundary lines."""
    pt1 = (int(round(line.p1[0])), int(round(line.p1[1])))
    pt2 = (int(round(line.p2[0])), int(round(line.p2[1])))

    if tolerance_px > 0 and line.length >= 1.0:
        nx = -line.dy / line.length
        ny = line.dx / line.length
        for sign in (-1, 1):
            off_x = nx * tolerance_px * sign
            off_y = ny * tolerance_px * sign
            b1 = (int(round(line.p1[0] + off_x)), int(round(line.p1[1] + off_y)))
            b2 = (int(round(line.p2[0] + off_x)), int(round(line.p2[1] + off_y)))
            cv2.line(frame, b1, b2, color, 1, cv2.LINE_AA)

    cv2.line(frame, pt1, pt2, color, 3, cv2.LINE_AA)
    cv2.putText(
        frame,
        label,
        (pt1[0] + 6, max(20, pt1[1] - 8)),
        cv2.FONT_HERSHEY_SIMPLEX,
        0.65,
        color,
        2,
        cv2.LINE_AA,
    )


def _draw_annotations(
    frame,
    detections: list[TrackedPerson],
    counter: ZoneCounter,
    anchor_mode: AnchorMode,
) -> None:
    """Draw both lines, tolerance buffers, track IDs, anchor points, states, and HUD."""
    _draw_line_with_tolerance(frame, counter.line_a, counter.tolerance_px, (0, 255, 255), "Line A")
    _draw_line_with_tolerance(frame, counter.line_b, counter.tolerance_px, (255, 165, 0), "Line B")

    state_colors = {
        "OUTSIDE": (235, 130, 59),   # Blue-ish
        "CROSSED_A": (34, 197, 94),  # Green
        "CROSSED_B": (0, 165, 255),  # Orange
    }

    for det in detections:
        x1, y1, x2, y2 = det.bbox
        zone_state = counter.get_track_state(det.track_id)
        color = state_colors.get(zone_state, (235, 130, 59))

        cv2.rectangle(frame, (x1, y1), (x2, y2), color, 2)
        ax, ay = int(round(det.anchor[0])), int(round(det.anchor[1]))
        cv2.circle(frame, (ax, ay), 5, (0, 0, 255), -1)

        label = f"ID {det.track_id} | {zone_state}"
        cv2.putText(
            frame,
            label,
            (x1, max(20, y1 - 8)),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.52,
            color,
            2,
            cv2.LINE_AA,
        )

    # Top-left HUD with counts and diagnostic info
    dir_text = "IN: A->B | OUT: B->A" if counter.in_direction == "A_TO_B" else "IN: B->A | OUT: A->B"
    cv2.rectangle(frame, (12, 12), (310, 118), (17, 24, 39), -1)
    cv2.putText(frame, f"IN:  {counter.in_count}", (24, 38), cv2.FONT_HERSHEY_SIMPLEX, 0.72, (34, 197, 94), 2, cv2.LINE_AA)
    cv2.putText(frame, f"OUT: {counter.out_count}", (24, 65), cv2.FONT_HERSHEY_SIMPLEX, 0.72, (68, 68, 239), 2, cv2.LINE_AA)
    cv2.putText(frame, dir_text, (24, 88), cv2.FONT_HERSHEY_SIMPLEX, 0.48, (229, 231, 235), 1, cv2.LINE_AA)
    cv2.putText(
        frame,
        f"anchor={anchor_mode} tol={int(counter.tolerance_px)}px tb={counter.turnback_count}",
        (24, 108),
        cv2.FONT_HERSHEY_SIMPLEX,
        0.45,
        (156, 163, 175),
        1,
        cv2.LINE_AA,
    )


def process_video(
    input_path: Path,
    output_path: Path,
    model_path: Path,
    norm_line_a: tuple[tuple[float, float], tuple[float, float]],
    norm_line_b: tuple[tuple[float, float], tuple[float, float]],
    in_direction: InDirection = "A_TO_B",
    tolerance_px: float = 10.0,
    anchor_mode: AnchorMode = "center",
    tracker: PersonDetectorTracker | None = None,
) -> ProcessResult:
    """Detect, track, count two-line zone crossings, and write an annotated MP4 video."""
    start_time = time.perf_counter()

    cap = cv2.VideoCapture(str(input_path))
    if not cap.isOpened():
        raise ValueError(f"Unable to open video: {input_path}")

    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    fps = float(cap.get(cv2.CAP_PROP_FPS)) or 30.0
    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))

    logger.info(
        "Processing started: %s (%dx%d @ %.2f FPS, %d frames, anchor=%s, tol=%.1fpx)",
        input_path.name,
        width,
        height,
        fps,
        total_frames,
        anchor_mode,
        tolerance_px,
    )

    line_a = _scale_line(norm_line_a, width, height)
    line_b = _scale_line(norm_line_b, width, height)

    output_path.parent.mkdir(parents=True, exist_ok=True)
    writer = _create_video_writer(output_path, fps, (width, height))

    detector = tracker or PersonDetectorTracker(model_path=model_path, anchor_mode=anchor_mode)
    detector.reset()
    counter = ZoneCounter(
        line_a=line_a,
        line_b=line_b,
        in_direction=in_direction,
        tolerance_px=tolerance_px,
    )

    frame_idx = 0
    try:
        while True:
            ok, frame = cap.read()
            if not ok or frame is None:
                break

            detections = detector.track_frame(frame, anchor_mode=anchor_mode)
            counter.update(detections, frame_idx=frame_idx, fps=fps)
            _draw_annotations(
                frame=frame,
                detections=detections,
                counter=counter,
                anchor_mode=anchor_mode,
            )
            writer.write(frame)
            frame_idx += 1
            if frame_idx % 30 == 0:
                logger.info(
                    "Processing %s: frame %d/%d (IN=%d, OUT=%d)",
                    input_path.name,
                    frame_idx,
                    total_frames,
                    counter.in_count,
                    counter.out_count,
                )
    finally:
        cap.release()
        writer.release()

    _convert_to_browser_compatible_mp4(output_path)

    elapsed = round(time.perf_counter() - start_time, 2)
    logger.info(
        "Processing complete: %s in %.2fs — IN=%d, OUT=%d, turnbacks=%d",
        input_path.name,
        elapsed,
        counter.in_count,
        counter.out_count,
        counter.turnback_count,
    )
    return ProcessResult(
        output_path=output_path,
        in_count=counter.in_count,
        out_count=counter.out_count,
        turnback_count=counter.turnback_count,
        events=[asdict(ev) for ev in counter.events],
        debug_logs=counter.debug_logs,
        processing_time_sec=elapsed,
        frame_count=frame_idx,
        fps=round(fps, 2),
        anchor_mode=anchor_mode,
        tolerance_px=tolerance_px,
    )
