"""YOLO26s + ByteTrack person detector and tracker."""

from dataclasses import dataclass
from pathlib import Path
import shutil
from typing import Literal
import numpy as np

AnchorMode = Literal["bottom_center", "center"]


@dataclass(frozen=True)
class TrackedPerson:
    track_id: int
    bbox: tuple[int, int, int, int]
    confidence: float
    anchor: tuple[float, float]


def compute_anchor(
    bbox: tuple[int, int, int, int],
    anchor_mode: AnchorMode = "center",
) -> tuple[float, float]:
    """Compute the tracked anchor point from a bounding box (x1, y1, x2, y2)."""
    x1, y1, x2, y2 = bbox
    cx = (x1 + x2) / 2.0
    if anchor_mode == "center":
        return (cx, (y1 + y2) / 2.0)
    return (cx, float(y2))


class PersonDetectorTracker:
    """Detect and track people (COCO class 0) using YOLO26s and ByteTrack."""

    def __init__(
        self,
        model_path: Path,
        conf_threshold: float = 0.35,
        tracker_config: str = "bytetrack.yaml",
        anchor_mode: AnchorMode = "center",
    ) -> None:
        self.model_path = Path(model_path)
        self.conf_threshold = conf_threshold
        self.tracker_config = tracker_config
        self.anchor_mode: AnchorMode = anchor_mode
        self.model = self._load_model()

    def _load_model(self):
        from ultralytics import YOLO

        if self.model_path.exists():
            return YOLO(str(self.model_path))

        self.model_path.parent.mkdir(parents=True, exist_ok=True)
        model = YOLO(self.model_path.name)
        downloaded = Path(self.model_path.name)
        if downloaded.exists() and downloaded.resolve() != self.model_path.resolve():
            shutil.move(str(downloaded), str(self.model_path))
            model = YOLO(str(self.model_path))
        return model

    def reset(self) -> None:
        """Reset tracker state between videos so track IDs do not carry over."""
        if hasattr(self.model, "predictor") and self.model.predictor is not None:
            if hasattr(self.model.predictor, "trackers"):
                self.model.predictor.trackers = []
            self.model.predictor = None

    def track_frame(
        self,
        frame: np.ndarray,
        anchor_mode: AnchorMode | None = None,
    ) -> list[TrackedPerson]:
        """Run person detection + ByteTrack on a single BGR frame."""
        results = self.model.track(
            frame,
            classes=[0],
            persist=True,
            tracker=self.tracker_config,
            conf=self.conf_threshold,
            verbose=False,
        )
        if not results:
            return []

        boxes = results[0].boxes
        if boxes is None or boxes.id is None:
            return []

        mode = anchor_mode or self.anchor_mode
        xyxy_list = boxes.xyxy.cpu().numpy()
        track_ids = boxes.id.int().cpu().tolist()
        confs = boxes.conf.cpu().tolist()

        tracked: list[TrackedPerson] = []
        for coords, track_id, conf in zip(xyxy_list, track_ids, confs):
            x1, y1, x2, y2 = (int(round(v)) for v in coords)
            bbox = (x1, y1, x2, y2)
            tracked.append(
                TrackedPerson(
                    track_id=int(track_id),
                    bbox=bbox,
                    confidence=float(conf),
                    anchor=compute_anchor(bbox, mode),
                )
            )
        return tracked
