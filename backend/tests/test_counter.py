"""Unit tests for two-line ZoneCounter state machine and edge cases."""

from dataclasses import dataclass
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from cv.counter import LineSegment, ZoneCounter


@dataclass
class DummyDetection:
    track_id: int
    anchor: tuple[float, float]


class TestZoneCounter(unittest.TestCase):
    def setUp(self) -> None:
        # Zone between Line A (y=200) and Line B (y=300), A_TO_B is IN
        self.counter = ZoneCounter(
            line_a=LineSegment((100, 200), (400, 200)),
            line_b=LineSegment((100, 300), (400, 300)),
            in_direction="A_TO_B",
            tolerance_px=10.0,
            max_missing_frames=15,
        )

    def test_in_and_out_two_line_sequences(self) -> None:
        # Person 1: outside A (y=170) -> crosses A (y=250) -> crosses B (y=330) => 1 IN
        self.counter.update([DummyDetection(1, (250, 170))], frame_idx=0)
        self.counter.update([DummyDetection(1, (250, 250))], frame_idx=1)
        self.assertEqual(self.counter.get_track_state(1), "CROSSED_A")
        events = self.counter.update([DummyDetection(1, (250, 330))], frame_idx=2)
        self.assertEqual(len(events), 1)
        self.assertEqual(events[0].direction, "IN")
        self.assertEqual(self.counter.get_track_state(1), "OUTSIDE")

        # Person 1 returns: crosses B (y=250) -> crosses A (y=170) => 1 OUT
        self.counter.update([DummyDetection(1, (250, 250))], frame_idx=3)
        self.assertEqual(self.counter.get_track_state(1), "CROSSED_B")
        events = self.counter.update([DummyDetection(1, (250, 170))], frame_idx=4)
        self.assertEqual(len(events), 1)
        self.assertEqual(events[0].direction, "OUT")
        self.assertEqual((self.counter.in_count, self.counter.out_count), (1, 1))

    def test_tolerance_buffer_prevents_loitering_double_count(self) -> None:
        self.counter.update([DummyDetection(2, (250, 170))], frame_idx=0)
        # Jitter inside Line A's +/-10px buffer (192..208) does not enter zone
        for idx, y in enumerate([192, 208, 195, 206, 193], start=1):
            self.counter.update([DummyDetection(2, (250, y))], frame_idx=idx)
            self.assertEqual(self.counter.get_track_state(2), "OUTSIDE")
        self.assertEqual((self.counter.in_count, self.counter.out_count), (0, 0))

    def test_turnback_after_first_line_not_counted(self) -> None:
        # Crosses Line A into zone, then turns back across Line A
        self.counter.update([DummyDetection(3, (250, 170))], frame_idx=0)
        self.counter.update([DummyDetection(3, (250, 240))], frame_idx=1)
        self.assertEqual(self.counter.get_track_state(3), "CROSSED_A")
        self.counter.update([DummyDetection(3, (250, 170))], frame_idx=2)
        self.assertEqual(self.counter.get_track_state(3), "OUTSIDE")
        self.assertEqual((self.counter.in_count, self.counter.out_count), (0, 0))
        self.assertEqual(self.counter.turnback_count, 1)

    def test_diagonal_lines_and_fast_single_frame_crossing(self) -> None:
        diag_counter = ZoneCounter(
            line_a=LineSegment((100, 150), (350, 250)),
            line_b=LineSegment((100, 250), (350, 350)),
            in_direction="B_TO_A",
            tolerance_px=10.0,
        )
        # Fast jump from y=380 (below B) to y=120 (above A) in 1 frame => crosses B then A => IN
        diag_counter.update([DummyDetection(4, (220, 380))], frame_idx=0)
        events = diag_counter.update([DummyDetection(4, (220, 120))], frame_idx=1)
        self.assertEqual(len(events), 1)
        self.assertEqual(events[0].direction, "IN")

    def test_simultaneous_opposite_direction_crossings(self) -> None:
        self.counter.update(
            [DummyDetection(10, (200, 170)), DummyDetection(11, (300, 330))],
            frame_idx=0,
        )
        self.counter.update(
            [DummyDetection(10, (200, 250)), DummyDetection(11, (300, 250))],
            frame_idx=1,
        )
        events = self.counter.update(
            [DummyDetection(10, (200, 330)), DummyDetection(11, (300, 170))],
            frame_idx=2,
        )
        self.assertEqual(len(events), 2)
        self.assertEqual((self.counter.in_count, self.counter.out_count), (1, 1))

    def test_brief_occlusion_preserved_and_stale_pruned(self) -> None:
        self.counter.update([DummyDetection(5, (250, 170))], frame_idx=0)
        self.counter.update([DummyDetection(5, (250, 250))], frame_idx=1)
        # Missing for 10 frames (< 15), reappears past Line B -> still counts IN
        events = self.counter.update([DummyDetection(5, (250, 330))], frame_idx=11)
        self.assertEqual(len(events), 1)
        self.assertEqual(events[0].direction, "IN")

        # Missing for > 15 frames -> pruned
        self.counter.update([], frame_idx=30)
        self.assertNotIn(5, self.counter._tracks)


if __name__ == "__main__":
    unittest.main()
