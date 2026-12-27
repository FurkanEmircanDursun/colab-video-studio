"""Pydantic v2 data models for Colab Video Studio Worker."""

from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, Field

AspectRatio = Literal["16:9", "9:16", "1:1"]
SceneMode = Literal["i2v", "lipsync"]
QualityPreset = Literal["draft", "final"]
TransitionType = Literal["cut", "fade", "dissolve"]
SubtitleStyle = Literal["reels", "youtube", "minimal", "none"]
JobState = Literal["queued", "running", "completed", "failed", "cancelled"]


class SceneConfig(BaseModel):
    id: str
    image_filename: str
    mode: SceneMode = "i2v"
    prompt: str = ""
    negative_prompt: str = "blurry, distorted, low quality, watermark, text"
    camera_motion: str = "static"
    duration_sec: float = Field(default=5.0, ge=2.0, le=300.0)
    audio_start_sec: Optional[float] = Field(default=None, ge=0.0)
    audio_end_sec: Optional[float] = Field(default=None, gt=0.0)
    transition: TransitionType = "fade"
    seed: int = -1


class RenderJobRequest(BaseModel):
    project_name: str = Field(default="Yeni Proje", min_length=1, max_length=120)
    aspect_ratio: AspectRatio = "16:9"
    quality: QualityPreset = "draft"
    fps: int = Field(default=16, ge=12, le=30)
    scenes: list[SceneConfig] = Field(min_length=1)
    voice_filename: Optional[str] = None
    music_filename: Optional[str] = None
    music_volume: float = Field(default=0.25, ge=0.0, le=1.0)
    enable_ducking: bool = True
    subtitle_style: SubtitleStyle = "reels"
    subtitle_language: Optional[str] = None


class JobStatus(BaseModel):
    job_id: str
    project_name: str
    status: JobState
    progress: float = Field(ge=0.0, le=100.0)
    stage: str
    current_scene_index: int = 0
    total_scenes: int = 1
    message: str = ""
    output_filename: Optional[str] = None
    created_at: str
    updated_at: str
    error: Optional[str] = None


class HealthResponse(BaseModel):
    status: str
    gpu_name: str
    vram_total_gb: float
    vram_free_gb: float
    comfyui_connected: bool
    drive_mounted: bool
    mock_mode: bool


class UploadResponse(BaseModel):
    filename: str
    original_name: str
    kind: Literal["image", "voice", "music"]
    size_bytes: int
    duration_sec: Optional[float] = None
    url: str
