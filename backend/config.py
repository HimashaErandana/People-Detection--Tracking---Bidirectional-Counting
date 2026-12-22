"""Application configuration loaded from backend/.env."""

from dataclasses import dataclass
from pathlib import Path
import os
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")


@dataclass(frozen=True)
class Settings:
    app_host: str = os.getenv("APP_HOST", "0.0.0.0")
    app_port: int = int(os.getenv("APP_PORT", "8000"))
    cors_origins: tuple[str, ...] = tuple(
        origin.strip()
        for origin in os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",")
        if origin.strip()
    )
    model_path: Path = BASE_DIR / os.getenv("MODEL_PATH", "models/yolo26s.pt")
    storage_dir: Path = BASE_DIR / os.getenv("STORAGE_DIR", "storage")
    max_video_size_mb: int = int(os.getenv("MAX_VIDEO_SIZE_MB", "25"))
    max_video_duration_sec: int = int(os.getenv("MAX_VIDEO_DURATION_SEC", "15"))


settings = Settings()
