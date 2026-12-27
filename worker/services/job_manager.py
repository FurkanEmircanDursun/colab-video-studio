"""Job queue manager with per-job persistence and WebSocket progress broadcast."""

from __future__ import annotations

import asyncio
import json
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from worker import config
from worker.models import JobStatus, RenderJobRequest
from worker.services import ffmpeg_pipeline
from worker.services.comfy_client import ComfyUIClient
from worker.services.subtitles import generate_ass_subtitles


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class JobManager:
    def __init__(self) -> None:
        self.queue: asyncio.Queue[tuple[str, RenderJobRequest]] = asyncio.Queue()
        self.jobs: dict[str, JobStatus] = {}
        self.cancelled_jobs: set[str] = set()
        self.subscribers: dict[str, set[asyncio.Queue[JobStatus]]] = {}
        self.comfy = ComfyUIClient(base_url=config.COMFYUI_URL, workflows_dir=config.WORKFLOWS_DIR)
        self._worker_task: Optional[asyncio.Task[None]] = None
        self._load_existing_jobs()

    def _job_dir(self, job_id: str) -> Path:
        return config.OUTPUT_DIR / job_id

    def _load_existing_jobs(self) -> None:
        if not config.OUTPUT_DIR.exists():
            return
        for entry in sorted(config.OUTPUT_DIR.iterdir(), reverse=True):
            meta = entry / "job.json"
            if meta.is_file():
                try:
                    data = json.loads(meta.read_text(encoding="utf-8"))
                    status = JobStatus(**data)
                    self.jobs[status.job_id] = status
                except Exception:
                    continue

    def _persist_job(self, status: JobStatus) -> None:
        job_dir = self._job_dir(status.job_id)
        job_dir.mkdir(parents=True, exist_ok=True)
        (job_dir / "job.json").write_text(status.model_dump_json(indent=2), encoding="utf-8")

    async def _broadcast(self, status: JobStatus) -> None:
        self._persist_job(status)
        queues = list(self.subscribers.get(status.job_id, set()))
        for q in queues:
            try:
                q.put_nowait(status)
            except asyncio.QueueFull:
                pass

    def subscribe(self, job_id: str) -> asyncio.Queue[JobStatus]:
        q: asyncio.Queue[JobStatus] = asyncio.Queue(maxsize=100)
        self.subscribers.setdefault(job_id, set()).add(q)
        return q

    def unsubscribe(self, job_id: str, q: asyncio.Queue[JobStatus]) -> None:
        group = self.subscribers.get(job_id)
        if group:
            group.discard(q)
            if not group:
                self.subscribers.pop(job_id, None)

    async def start(self) -> None:
        self.queue = asyncio.Queue()
        self.subscribers.clear()
        if self._worker_task is None or self._worker_task.done():
            self._worker_task = asyncio.create_task(self._worker_loop())

    async def stop(self) -> None:
        if self._worker_task:
            self._worker_task.cancel()
            try:
                await self._worker_task
            except asyncio.CancelledError:
                pass
            self._worker_task = None

    async def enqueue(self, req: RenderJobRequest) -> JobStatus:
        job_id = uuid.uuid4().hex[:12]
        now = _now_iso()
        status = JobStatus(
            job_id=job_id,
            project_name=req.project_name,
            status="queued",
            progress=0.0,
            stage="Kuyrukta",
            current_scene_index=0,
            total_scenes=len(req.scenes),
            message="İş kuyruğa alındı, GPU bekleniyor.",
            created_at=now,
            updated_at=now,
        )
        self.jobs[job_id] = status
        await self._broadcast(status)
        await self.queue.put((job_id, req))
        return status

    def get_job(self, job_id: str) -> Optional[JobStatus]:
        return self.jobs.get(job_id)

    def list_jobs(self) -> list[JobStatus]:
        return sorted(self.jobs.values(), key=lambda j: j.created_at, reverse=True)

    async def cancel_job(self, job_id: str) -> Optional[JobStatus]:
        status = self.jobs.get(job_id)
        if not status:
            return None
        self.cancelled_jobs.add(job_id)
        if status.status in {"queued", "running"}:
            status.status = "cancelled"
            status.stage = "İptal Edildi"
            status.message = "Kullanıcı tarafından iptal edildi."
            status.updated_at = _now_iso()
            await self._broadcast(status)
        return status

    async def _update(
        self,
        job_id: str,
        *,
        status: Optional[str] = None,
        progress: Optional[float] = None,
        stage: Optional[str] = None,
        current_scene_index: Optional[int] = None,
        message: Optional[str] = None,
        output_filename: Optional[str] = None,
        error: Optional[str] = None,
    ) -> None:
        job = self.jobs[job_id]
        if status is not None:
            job.status = status  # type: ignore[assignment]
        if progress is not None:
            job.progress = round(min(100.0, max(0.0, progress)), 1)
        if stage is not None:
            job.stage = stage
        if current_scene_index is not None:
            job.current_scene_index = current_scene_index
        if message is not None:
            job.message = message
        if output_filename is not None:
            job.output_filename = output_filename
        if error is not None:
            job.error = error
        job.updated_at = _now_iso()
        await self._broadcast(job)

    async def _worker_loop(self) -> None:
        while True:
            job_id, req = await self.queue.get()
            try:
                if job_id in self.cancelled_jobs:
                    continue
                await self._run_job(job_id, req)
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                await self._update(
                    job_id,
                    status="failed",
                    stage="Hata",
                    message="Üretim sırasında bir hata oluştu.",
                    error=str(exc),
                )
            finally:
                self.cancelled_jobs.discard(job_id)
                self.queue.task_done()

    def _safe_upload_path(self, filename: str) -> Path:
        candidate = (config.UPLOAD_DIR / Path(filename).name).resolve()
        if config.UPLOAD_DIR.resolve() not in candidate.parents:
            raise ValueError(f"Geçersiz dosya yolu: {filename}")
        if not candidate.exists():
            raise FileNotFoundError(f"Yüklenen dosya bulunamadı: {filename}")
        return candidate

    async def _run_job(self, job_id: str, req: RenderJobRequest) -> None:
        job_dir = self._job_dir(job_id)
        scenes_dir = job_dir / "scenes"
        scenes_dir.mkdir(parents=True, exist_ok=True)
        tmp_dir = job_dir / "tmp"
        tmp_dir.mkdir(parents=True, exist_ok=True)

        width, height = self.comfy.resolve_dimensions(req.aspect_ratio, req.quality)
        total = len(req.scenes)

        await self._update(
            job_id,
            status="running",
            progress=2.0,
            stage="Hazırlanıyor",
            message=f"{total} sahne için üretim başlıyor ({width}x{height}, {req.fps} FPS).",
        )

        voice_path = self._safe_upload_path(req.voice_filename) if req.voice_filename else None
        music_path = self._safe_upload_path(req.music_filename) if req.music_filename else None

        rendered_clips: list[Path] = []
        transitions = [s.transition for s in req.scenes]

        for idx, scene in enumerate(req.scenes, start=1):
            if job_id in self.cancelled_jobs:
                return

            base_pct = 5.0 + ((idx - 1) / total) * 65.0
            span_pct = 65.0 / total
            image_path = self._safe_upload_path(scene.image_filename)
            raw_clip = tmp_dir / f"raw_{idx:03d}.mp4"
            final_clip = scenes_dir / f"scene_{idx:03d}.mp4"

            mode_label = "Konuşan Karakter (S2V)" if scene.mode == "lipsync" else "Sinematik (I2V)"
            await self._update(
                job_id,
                progress=base_pct,
                current_scene_index=idx,
                stage=f"Sahne {idx}/{total}",
                message=f"Sahne {idx} üretiliyor: {mode_label}...",
            )

            if config.MOCK_MODE:
                await asyncio.sleep(0.15)
                await ffmpeg_pipeline.generate_mock_clip(
                    image_path=image_path,
                    width=width,
                    height=height,
                    duration=min(scene.duration_sec, 3.0),
                    fps=req.fps,
                    output_mp4=final_clip,
                )
            else:
                uploaded_img = await self.comfy.upload_file(image_path, file_type="image")

                if scene.mode == "lipsync":
                    if not voice_path:
                        raise ValueError(
                            f"Sahne {idx} 'Konuşan Karakter' modunda ancak ana seslendirme dosyası yüklenmedi."
                        )
                    scene_audio = tmp_dir / f"audio_{idx:03d}.wav"
                    await ffmpeg_pipeline.slice_audio(
                        voice_path,
                        scene.audio_start_sec,
                        scene.audio_end_sec,
                        scene_audio,
                    )
                    uploaded_audio = await self.comfy.upload_file(scene_audio, file_type="audio")
                    workflow = self.comfy.build_s2v_workflow(
                        image_name=uploaded_img,
                        audio_name=uploaded_audio,
                        positive_prompt=scene.prompt,
                        negative_prompt=scene.negative_prompt,
                        aspect_ratio=req.aspect_ratio,
                        quality=req.quality,
                        duration_sec=scene.duration_sec,
                        fps=req.fps,
                        camera_motion=scene.camera_motion,
                        seed=scene.seed,
                        filename_prefix=f"{job_id}_s{idx:03d}",
                    )
                else:
                    workflow = self.comfy.build_i2v_workflow(
                        image_name=uploaded_img,
                        positive_prompt=scene.prompt,
                        negative_prompt=scene.negative_prompt,
                        aspect_ratio=req.aspect_ratio,
                        quality=req.quality,
                        duration_sec=scene.duration_sec,
                        fps=req.fps,
                        camera_motion=scene.camera_motion,
                        seed=scene.seed,
                        filename_prefix=f"{job_id}_s{idx:03d}",
                    )

                def _on_progress(frac: float, detail: str) -> None:
                    job = self.jobs[job_id]
                    job.progress = round(base_pct + frac * span_pct * 0.9, 1)
                    job.message = f"Sahne {idx}/{total} — {detail}"
                    job.updated_at = _now_iso()

                await self.comfy.queue_and_wait(workflow, raw_clip, on_progress=_on_progress)
                await ffmpeg_pipeline.normalize_clip(raw_clip, width, height, req.fps, final_clip)

            rendered_clips.append(final_clip)

        if job_id in self.cancelled_jobs:
            return

        await self._update(
            job_id,
            progress=74.0,
            stage="Birleştiriliyor",
            message="Sahneler geçiş efektleriyle birleştiriliyor...",
        )
        merged_video = tmp_dir / "merged.mp4"
        await ffmpeg_pipeline.concat_scenes(rendered_clips, transitions, merged_video)

        ass_path: Optional[Path] = None
        if voice_path and req.subtitle_style != "none":
            await self._update(
                job_id,
                progress=82.0,
                stage="Altyazı Üretiliyor",
                message="Faster-Whisper ile kelime bazlı altyazı çıkarılıyor...",
            )
            ass_candidate = job_dir / "subtitles.ass"
            ass_path = await asyncio.to_thread(
                generate_ass_subtitles,
                voice_path,
                ass_candidate,
                req.subtitle_style,
                width,
                height,
                req.subtitle_language,
                config.MOCK_MODE,
            )

        if job_id in self.cancelled_jobs:
            return

        await self._update(
            job_id,
            progress=92.0,
            stage="Miksaj & Final",
            message="Seslendirme, arka plan müziği ve altyazılar birleştiriliyor...",
        )
        final_output = job_dir / "final.mp4"
        await ffmpeg_pipeline.mix_audio_and_subtitles(
            video_path=merged_video,
            voice_path=voice_path,
            music_path=music_path,
            music_volume=req.music_volume,
            enable_ducking=req.enable_ducking,
            ass_subtitle_path=ass_path,
            output_mp4=final_output,
        )

        relative_output = f"{job_id}/final.mp4"
        await self._update(
            job_id,
            status="completed",
            progress=100.0,
            stage="Tamamlandı",
            message="Video başarıyla üretildi ve kaydedildi.",
            output_filename=relative_output,
        )
