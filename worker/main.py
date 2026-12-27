"""FastAPI entrypoint for the Colab Video Studio GPU Worker."""

from __future__ import annotations

import asyncio
import secrets
import shutil
import subprocess
import uuid
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal, Optional

from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, Query, UploadFile, WebSocket, WebSocketDisconnect, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from worker import config
from worker.models import HealthResponse, JobStatus, RenderJobRequest, UploadResponse
from worker.services import ffmpeg_pipeline
from worker.services.job_manager import JobManager

job_manager = JobManager()


def _verify_token(
    authorization: Optional[str] = Header(default=None),
    token: Optional[str] = Query(default=None),
) -> str:
    provided: Optional[str] = None
    if authorization and authorization.lower().startswith("bearer "):
        provided = authorization[7:].strip()
    elif token:
        provided = token.strip()

    if not provided or not secrets.compare_digest(provided, config.API_TOKEN):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Geçersiz veya eksik API token.",
        )
    return provided


def _query_gpu_info() -> tuple[str, float, float]:
    if config.MOCK_MODE:
        return "Mock GPU (Test Modu)", 80.0, 74.5
    if shutil.which("nvidia-smi") is None:
        return "GPU Bulunamadı (CPU)", 0.0, 0.0
    try:
        out = subprocess.check_output(
            [
                "nvidia-smi",
                "--query-gpu=name,memory.total,memory.free",
                "--format=csv,noheader,nounits",
            ],
            text=True,
            timeout=5,
        ).strip()
        first = out.splitlines()[0]
        name, total_mb, free_mb = [part.strip() for part in first.split(",")]
        return name, round(float(total_mb) / 1024.0, 1), round(float(free_mb) / 1024.0, 1)
    except Exception:
        return "NVIDIA GPU", 0.0, 0.0


@asynccontextmanager
async def lifespan(_app: FastAPI):
    await job_manager.start()
    yield
    await job_manager.stop()


app = FastAPI(
    title="Colab Video Studio Worker",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health", response_model=HealthResponse, dependencies=[Depends(_verify_token)])
async def health() -> HealthResponse:
    gpu_name, vram_total, vram_free = _query_gpu_info()
    comfy_ok = True if config.MOCK_MODE else (await job_manager.comfy.check_health())[0]
    drive_mounted = config.DRIVE_MOUNT_PATH.exists()
    return HealthResponse(
        status="ok",
        gpu_name=gpu_name,
        vram_total_gb=vram_total,
        vram_free_gb=vram_free,
        comfyui_connected=comfy_ok,
        drive_mounted=drive_mounted,
        mock_mode=config.MOCK_MODE,
    )


@app.post("/api/upload", response_model=UploadResponse, dependencies=[Depends(_verify_token)])
async def upload_file(
    file: UploadFile = File(...),
    kind: Literal["image", "voice", "music"] = Form(...),
) -> UploadResponse:
    original_name = file.filename or f"{kind}.bin"
    suffix = Path(original_name).suffix.lower() or (".png" if kind == "image" else ".mp3")
    stored_name = f"{kind}_{uuid.uuid4().hex[:10]}{suffix}"
    dest = config.UPLOAD_DIR / stored_name

    max_bytes = config.MAX_UPLOAD_SIZE_MB * 1024 * 1024
    written = 0
    with dest.open("wb") as handle:
        while True:
            chunk = await file.read(1024 * 1024)
            if not chunk:
                break
            written += len(chunk)
            if written > max_bytes:
                dest.unlink(missing_ok=True)
                raise HTTPException(status_code=413, detail="Dosya boyutu limiti aşıldı.")
            handle.write(chunk)

    duration_sec: Optional[float] = None
    if kind in {"voice", "music"}:
        dur = await ffmpeg_pipeline.probe_duration(dest)
        duration_sec = round(dur, 2) if dur > 0 else None

    return UploadResponse(
        filename=stored_name,
        original_name=original_name,
        kind=kind,
        size_bytes=written,
        duration_sec=duration_sec,
        url=f"/api/files/uploads/{stored_name}",
    )


@app.post("/api/jobs", response_model=JobStatus, dependencies=[Depends(_verify_token)])
async def create_job(req: RenderJobRequest) -> JobStatus:
    for scene in req.scenes:
        candidate = (config.UPLOAD_DIR / Path(scene.image_filename).name).resolve()
        if not candidate.exists():
            raise HTTPException(
                status_code=400,
                detail=f"Sahne görseli bulunamadı: {scene.image_filename}",
            )
    if req.voice_filename and not (config.UPLOAD_DIR / Path(req.voice_filename).name).exists():
        raise HTTPException(status_code=400, detail=f"Ses dosyası bulunamadı: {req.voice_filename}")
    if req.music_filename and not (config.UPLOAD_DIR / Path(req.music_filename).name).exists():
        raise HTTPException(status_code=400, detail=f"Müzik dosyası bulunamadı: {req.music_filename}")

    return await job_manager.enqueue(req)


@app.get("/api/jobs", response_model=list[JobStatus], dependencies=[Depends(_verify_token)])
async def list_jobs() -> list[JobStatus]:
    return job_manager.list_jobs()


@app.get("/api/jobs/{job_id}", response_model=JobStatus, dependencies=[Depends(_verify_token)])
async def get_job(job_id: str) -> JobStatus:
    job = job_manager.get_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="İş bulunamadı.")
    return job


@app.post("/api/jobs/{job_id}/cancel", response_model=JobStatus, dependencies=[Depends(_verify_token)])
async def cancel_job(job_id: str) -> JobStatus:
    job = await job_manager.cancel_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="İş bulunamadı.")
    return job


@app.websocket("/ws/jobs/{job_id}")
async def ws_job_progress(websocket: WebSocket, job_id: str, token: Optional[str] = Query(default=None)):
    if not token or not secrets.compare_digest(token.strip(), config.API_TOKEN):
        await websocket.close(code=4401)
        return

    job = job_manager.get_job(job_id)
    if not job:
        await websocket.close(code=4404)
        return

    await websocket.accept()
    sub_queue = job_manager.subscribe(job_id)
    try:
        await websocket.send_json(job.model_dump())
        if job.status in {"completed", "failed", "cancelled"}:
            return
        while True:
            try:
                updated = await asyncio.wait_for(sub_queue.get(), timeout=20.0)
                await websocket.send_json(updated.model_dump())
                if updated.status in {"completed", "failed", "cancelled"}:
                    break
            except asyncio.TimeoutError:
                await websocket.send_json(job_manager.get_job(job_id).model_dump())  # type: ignore[union-attr]
    except WebSocketDisconnect:
        pass
    finally:
        job_manager.unsubscribe(job_id, sub_queue)


@app.get("/api/files/{kind}/{file_path:path}", dependencies=[Depends(_verify_token)])
async def serve_file(kind: Literal["uploads", "outputs"], file_path: str):
    root = (config.UPLOAD_DIR if kind == "uploads" else config.OUTPUT_DIR).resolve()
    target = (root / file_path).resolve()
    if root not in target.parents or not target.is_file():
        raise HTTPException(status_code=404, detail="Dosya bulunamadı.")
    return FileResponse(target)
