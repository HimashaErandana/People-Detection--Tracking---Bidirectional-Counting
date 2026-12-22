"""FastAPI entry point for the People Detection, Tracking & Bidirectional Counting API."""

from pathlib import Path
import re
from typing import Literal
import uuid

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from config import settings
from cv.counter import InDirection
from cv.detector_tracker import AnchorMode, PersonDetectorTracker
from cv.video_processor import extract_video_info_and_preview, process_video

app = FastAPI(
    title="People Counting API",
    description="People detection, tracking, and bidirectional counting service.",
    version="0.2.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.cors_origins),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

_VIDEO_ID_RE = re.compile(r"^[a-f0-9]{32}$")
_tracker_instance: PersonDetectorTracker | None = None


def get_tracker() -> PersonDetectorTracker:
    """Lazily load and reuse the YOLO26s + ByteTrack instance."""
    global _tracker_instance
    if _tracker_instance is None:
        _tracker_instance = PersonDetectorTracker(model_path=settings.model_path)
    return _tracker_instance


def _validate_video_id(video_id: str) -> str:
    if not _VIDEO_ID_RE.match(video_id):
        raise HTTPException(status_code=400, detail="Invalid video_id format.")
    return video_id


class NormalizedPoint(BaseModel):
    x: float = Field(..., ge=0.0, le=1.0)
    y: float = Field(..., ge=0.0, le=1.0)


class NormalizedLine(BaseModel):
    p1: NormalizedPoint
    p2: NormalizedPoint


class ProcessRequest(BaseModel):
    video_id: str
    line_a: NormalizedLine
    line_b: NormalizedLine
    in_direction: InDirection = "A_TO_B"
    tolerance_px: float = Field(default=10.0, ge=0.0, le=100.0)
    anchor_mode: AnchorMode = "center"


@app.get("/health")
@app.get("/api/health")
def health_check() -> dict:
    """Return service health and model availability."""
    return {
        "status": "ok",
        "model_path": str(settings.model_path.name),
        "model_exists": settings.model_path.exists(),
    }


@app.post("/api/upload")
async def upload_video(file: UploadFile = File(...)) -> dict:
    """Validate an uploaded MP4 video, store it, and return metadata + preview frame."""
    filename = file.filename or ""
    if not filename.lower().endswith(".mp4"):
        raise HTTPException(
            status_code=400,
            detail="Invalid file format. Please upload an MP4 (.mp4) video.",
        )

    max_bytes = settings.max_video_size_mb * 1024 * 1024
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(content) > max_bytes:
        raise HTTPException(
            status_code=400,
            detail=f"File size exceeds the {settings.max_video_size_mb} MB limit.",
        )

    settings.storage_dir.mkdir(parents=True, exist_ok=True)
    video_id = uuid.uuid4().hex
    video_path: Path = settings.storage_dir / f"{video_id}.mp4"
    video_path.write_bytes(content)

    try:
        info = extract_video_info_and_preview(video_path)
        if (
            settings.max_video_duration_sec > 0
            and info.duration_sec > settings.max_video_duration_sec
        ):
            raise ValueError(
                f"Video duration ({info.duration_sec}s) exceeds the "
                f"{settings.max_video_duration_sec}s limit."
            )
    except ValueError as exc:
        video_path.unlink(missing_ok=True)
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        video_path.unlink(missing_ok=True)
        raise HTTPException(
            status_code=500, detail="Failed to inspect uploaded video."
        ) from exc

    return {
        "video_id": video_id,
        "filename": filename,
        "width": info.width,
        "height": info.height,
        "fps": info.fps,
        "frame_count": info.frame_count,
        "duration_sec": info.duration_sec,
        "preview_image": info.preview_image,
    }


@app.post("/api/process")
def process_uploaded_video(req: ProcessRequest) -> dict:
    """Run person detection, tracking, and two-line zone counting on an uploaded video."""
    video_id = _validate_video_id(req.video_id)
    input_path = settings.storage_dir / f"{video_id}.mp4"
    if not input_path.exists():
        raise HTTPException(status_code=404, detail="Uploaded video not found.")

    output_path = settings.storage_dir / f"{video_id}_annotated.mp4"
    try:
        result = process_video(
            input_path=input_path,
            output_path=output_path,
            model_path=settings.model_path,
            norm_line_a=(
                (req.line_a.p1.x, req.line_a.p1.y),
                (req.line_a.p2.x, req.line_a.p2.y),
            ),
            norm_line_b=(
                (req.line_b.p1.x, req.line_b.p1.y),
                (req.line_b.p2.x, req.line_b.p2.y),
            ),
            in_direction=req.in_direction,
            tolerance_px=req.tolerance_px,
            anchor_mode=req.anchor_mode,
            tracker=get_tracker(),
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=500, detail=f"Video processing failed: {exc}"
        ) from exc

    return {
        "video_id": video_id,
        "result_url": f"/api/videos/{video_id}/result",
        "in_count": result.in_count,
        "out_count": result.out_count,
        "turnback_count": result.turnback_count,
        "events": result.events,
        "debug_logs": result.debug_logs,
        "processing_time_sec": result.processing_time_sec,
        "frame_count": result.frame_count,
        "fps": result.fps,
        "anchor_mode": result.anchor_mode,
        "tolerance_px": result.tolerance_px,
    }


@app.get("/api/videos/{video_id}/result")
def get_result_video(video_id: str) -> FileResponse:
    """Serve the annotated output MP4 video for playback."""
    safe_id = _validate_video_id(video_id)
    output_path = settings.storage_dir / f"{safe_id}_annotated.mp4"
    if not output_path.exists():
        raise HTTPException(status_code=404, detail="Processed video not found.")

    return FileResponse(
        path=output_path,
        media_type="video/mp4",
        filename=f"{safe_id}_annotated.mp4",
    )
