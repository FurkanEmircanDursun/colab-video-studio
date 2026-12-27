"""Async client for ComfyUI Headless API and workflow template injection."""

from __future__ import annotations

import asyncio
import copy
import json
import random
import uuid
from pathlib import Path
from typing import Any, Callable, Optional

import httpx
import websockets

from worker.config import COMFYUI_URL, WORKFLOWS_DIR
from worker.models import AspectRatio, QualityPreset

CAMERA_MOTION_PROMPTS: dict[str, str] = {
    "static": "locked camera, subtle natural movement",
    "pan_left": "smooth slow camera pan left",
    "pan_right": "smooth slow camera pan right",
    "zoom_in": "cinematic slow dolly zoom in",
    "zoom_out": "cinematic slow dolly zoom out",
    "orbit": "subtle cinematic camera orbit around subject",
    "tilt_up": "smooth slow camera tilt upward",
    "handheld": "subtle organic handheld camera motion",
}

DIMENSION_TABLE: dict[tuple[AspectRatio, QualityPreset], tuple[int, int]] = {
    ("16:9", "draft"): (832, 480),
    ("9:16", "draft"): (480, 832),
    ("1:1", "draft"): (512, 512),
    ("16:9", "final"): (1280, 720),
    ("9:16", "final"): (720, 1280),
    ("1:1", "final"): (768, 768),
}


class ComfyUIClient:
    def __init__(self, base_url: str = COMFYUI_URL, workflows_dir: Path = WORKFLOWS_DIR) -> None:
        self.base_url = base_url.rstrip("/")
        self.workflows_dir = workflows_dir

    @staticmethod
    def resolve_dimensions(aspect_ratio: AspectRatio, quality: QualityPreset) -> tuple[int, int]:
        width, height = DIMENSION_TABLE.get((aspect_ratio, quality), (832, 480))
        # Ensure divisible by 16 for Wan VAE
        return (width // 16) * 16, (height // 16) * 16

    @staticmethod
    def compute_num_frames(duration_sec: float, fps: int) -> int:
        # Wan models require 4n + 1 frame counts (e.g., 17, 33, 49, 81, ...)
        raw = max(17, int(round(duration_sec * fps)) + 1)
        remainder = (raw - 1) % 4
        if remainder != 0:
            raw += 4 - remainder
        return raw

    @staticmethod
    def compose_prompt(base_prompt: str, camera_motion: str) -> str:
        motion_hint = CAMERA_MOTION_PROMPTS.get(camera_motion, "")
        parts = [p.strip() for p in (base_prompt, motion_hint) if p and p.strip()]
        return ", ".join(parts) if parts else "cinematic smooth motion, natural lighting, high detail"

    def load_template(self, filename: str) -> dict[str, Any]:
        template_path = self.workflows_dir / filename
        with template_path.open("r", encoding="utf-8") as handle:
            return json.load(handle)

    def build_i2v_workflow(
        self,
        *,
        image_name: str,
        positive_prompt: str,
        negative_prompt: str,
        aspect_ratio: AspectRatio,
        quality: QualityPreset,
        duration_sec: float,
        fps: int,
        camera_motion: str = "static",
        seed: int = -1,
        filename_prefix: str = "wan_i2v_scene",
    ) -> dict[str, Any]:
        wf = copy.deepcopy(self.load_template("wan_i2v.json"))
        width, height = self.resolve_dimensions(aspect_ratio, quality)
        num_frames = self.compute_num_frames(duration_sec, fps)
        steps = 6 if quality == "draft" else 24
        cfg = 1.0 if quality == "draft" else 3.5
        actual_seed = seed if seed >= 0 else random.randint(1, 2**31 - 1)

        wf["4"]["inputs"]["image"] = image_name
        wf["5"]["inputs"]["positive_prompt"] = self.compose_prompt(positive_prompt, camera_motion)
        wf["5"]["inputs"]["negative_prompt"] = negative_prompt
        wf["6"]["inputs"]["width"] = width
        wf["6"]["inputs"]["height"] = height
        wf["6"]["inputs"]["num_frames"] = num_frames
        wf["7"]["inputs"]["steps"] = steps
        wf["7"]["inputs"]["cfg"] = cfg
        wf["7"]["inputs"]["seed"] = actual_seed
        wf["9"]["inputs"]["frame_rate"] = fps
        wf["9"]["inputs"]["filename_prefix"] = filename_prefix
        return wf

    def build_s2v_workflow(
        self,
        *,
        image_name: str,
        audio_name: str,
        positive_prompt: str,
        negative_prompt: str,
        aspect_ratio: AspectRatio,
        quality: QualityPreset,
        duration_sec: float,
        fps: int,
        camera_motion: str = "static",
        seed: int = -1,
        filename_prefix: str = "wan_s2v_scene",
    ) -> dict[str, Any]:
        wf = copy.deepcopy(self.load_template("wan_s2v_infinitetalk.json"))
        width, height = self.resolve_dimensions(aspect_ratio, quality)
        num_frames = self.compute_num_frames(duration_sec, fps)
        steps = 6 if quality == "draft" else 20
        cfg = 1.0 if quality == "draft" else 3.0
        actual_seed = seed if seed >= 0 else random.randint(1, 2**31 - 1)

        wf["6"]["inputs"]["image"] = image_name
        wf["7"]["inputs"]["audio"] = audio_name
        wf["8"]["inputs"]["positive_prompt"] = self.compose_prompt(
            positive_prompt or "natural talking person, expressive face, subtle head movement",
            camera_motion,
        )
        wf["8"]["inputs"]["negative_prompt"] = negative_prompt
        wf["9"]["inputs"]["width"] = width
        wf["9"]["inputs"]["height"] = height
        wf["9"]["inputs"]["num_frames"] = num_frames
        wf["10"]["inputs"]["steps"] = steps
        wf["10"]["inputs"]["cfg"] = cfg
        wf["10"]["inputs"]["seed"] = actual_seed
        wf["10"]["inputs"]["context_frames"] = min(81, num_frames)
        wf["10"]["inputs"]["context_overlap"] = 16
        wf["12"]["inputs"]["frame_rate"] = fps
        wf["12"]["inputs"]["filename_prefix"] = filename_prefix
        return wf

    async def check_health(self) -> tuple[bool, dict[str, Any]]:
        try:
            async with httpx.AsyncClient(timeout=3.0) as client:
                resp = await client.get(f"{self.base_url}/system_stats")
                if resp.status_code == 200:
                    return True, resp.json()
        except Exception:
            pass
        return False, {}

    async def upload_file(self, path: Path, file_type: str = "image") -> str:
        endpoint = f"{self.base_url}/upload/image"
        mime = "application/octet-stream"
        if file_type == "image":
            mime = "image/png" if path.suffix.lower() == ".png" else "image/jpeg"
        elif file_type == "audio":
            mime = "audio/wav" if path.suffix.lower() == ".wav" else "audio/mpeg"

        async with httpx.AsyncClient(timeout=120.0) as client:
            with path.open("rb") as handle:
                files = {"image": (path.name, handle, mime)}
                data = {"overwrite": "true", "type": "input"}
                resp = await client.post(endpoint, files=files, data=data)
                resp.raise_for_status()
                payload = resp.json()
                return str(payload.get("name", path.name))

    async def queue_and_wait(
        self,
        workflow: dict[str, Any],
        output_path: Path,
        on_progress: Optional[Callable[[float, str], None]] = None,
        timeout_sec: float = 1800.0,
    ) -> Path:
        client_id = str(uuid.uuid4())
        ws_url = self.base_url.replace("http://", "ws://").replace("https://", "wss://")
        ws_url = f"{ws_url}/ws?clientId={client_id}"

        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.post(
                f"{self.base_url}/prompt",
                json={"prompt": workflow, "client_id": client_id},
            )
            resp.raise_for_status()
            prompt_id = resp.json()["prompt_id"]

        loop = asyncio.get_running_loop()
        deadline = loop.time() + timeout_sec

        try:
            async with websockets.connect(ws_url, ping_interval=30, ping_timeout=60) as ws:
                while loop.time() < deadline:
                    raw = await asyncio.wait_for(ws.recv(), timeout=60.0)
                    if not isinstance(raw, str):
                        continue
                    msg = json.loads(raw)
                    msg_type = msg.get("type")
                    data = msg.get("data", {})

                    if msg_type == "progress" and data.get("prompt_id") == prompt_id:
                        val = float(data.get("value", 0))
                        max_val = max(float(data.get("max", 1)), 1.0)
                        if on_progress:
                            on_progress(val / max_val, f"ComfyUI adımı {int(val)}/{int(max_val)}")
                    elif msg_type == "executing" and data.get("prompt_id") == prompt_id:
                        if data.get("node") is None:
                            break
                    elif msg_type == "execution_error" and data.get("prompt_id") == prompt_id:
                        raise RuntimeError(f"ComfyUI hatası: {data.get('exception_message', data)}")
        except asyncio.TimeoutError:
            pass

        # Fetch output video metadata from /history/{prompt_id}
        async with httpx.AsyncClient(timeout=120.0) as client:
            hist_resp = await client.get(f"{self.base_url}/history/{prompt_id}")
            hist_resp.raise_for_status()
            history = hist_resp.json().get(prompt_id, {})
            outputs = history.get("outputs", {})

            video_info: Optional[dict[str, str]] = None
            for node_output in outputs.values():
                for key in ("gifs", "videos", "images"):
                    items = node_output.get(key)
                    if items:
                        for item in items:
                            if str(item.get("filename", "")).lower().endswith((".mp4", ".webm", ".mov")):
                                video_info = item
                                break
                    if video_info:
                        break
                if video_info:
                    break

            if not video_info:
                raise RuntimeError("ComfyUI çıktısında MP4 video bulunamadı.")

            view_resp = await client.get(
                f"{self.base_url}/view",
                params={
                    "filename": video_info["filename"],
                    "subfolder": video_info.get("subfolder", ""),
                    "type": video_info.get("type", "output"),
                },
            )
            view_resp.raise_for_status()
            output_path.parent.mkdir(parents=True, exist_ok=True)
            output_path.write_bytes(view_resp.content)
            return output_path
