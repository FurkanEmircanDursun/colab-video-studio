"""Configuration loader for the Colab Video Studio GPU Worker."""

from __future__ import annotations

import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
WORKFLOWS_DIR = BASE_DIR / "workflows"


def _resolve_dir(env_key: str, default_subdir: str) -> Path:
    raw = os.getenv(env_key)
    path = Path(raw).expanduser().resolve() if raw else (BASE_DIR / default_subdir)
    path.mkdir(parents=True, exist_ok=True)
    return path


MOCK_MODE: bool = os.getenv("MOCK_MODE", "0").strip().lower() in {"1", "true", "yes"}

API_TOKEN: str = os.getenv("API_TOKEN") or ("dev-token" if MOCK_MODE else "change-me-in-colab")
COMFYUI_URL: str = os.getenv("COMFYUI_URL", "http://127.0.0.1:8188").rstrip("/")

OUTPUT_DIR: Path = _resolve_dir("OUTPUT_DIR", "outputs")
UPLOAD_DIR: Path = _resolve_dir("UPLOAD_DIR", "uploads")
TMP_DIR: Path = _resolve_dir("TMP_DIR", "tmp")

MAX_UPLOAD_SIZE_MB: int = int(os.getenv("MAX_UPLOAD_SIZE_MB", "500"))
DRIVE_MOUNT_PATH: Path = Path(os.getenv("DRIVE_MOUNT_PATH", "/content/drive/MyDrive"))
