"""Unit and integration tests for Colab Video Studio Worker (MOCK_MODE=1)."""

from __future__ import annotations

import os
import sys
import time
from pathlib import Path

os.environ["MOCK_MODE"] = "1"
os.environ["API_TOKEN"] = "test-secret-token"

ROOT = Path(__file__).resolve().parents[2]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from fastapi.testclient import TestClient  # noqa: E402

from worker.main import app  # noqa: E402
from worker.services.comfy_client import ComfyUIClient  # noqa: E402
from worker.services.subtitles import WordTiming, build_ass_from_words  # noqa: E402

HEADERS = {"Authorization": "Bearer test-secret-token"}


def test_auth_rejects_missing_or_wrong_token():
    with TestClient(app) as client:
        assert client.get("/api/health").status_code == 401
        assert client.get("/api/health", headers={"Authorization": "Bearer wrong"}).status_code == 401


def test_health_ok_with_valid_token():
    with TestClient(app) as client:
        resp = client.get("/api/health", headers=HEADERS)
        assert resp.status_code == 200
        body = resp.json()
        assert body["status"] == "ok"
        assert body["mock_mode"] is True
        assert body["comfyui_connected"] is True


def test_workflow_template_injection():
    comfy = ComfyUIClient()

    i2v = comfy.build_i2v_workflow(
        image_name="scene1.png",
        positive_prompt="a cinematic forest at sunrise",
        negative_prompt="blurry",
        aspect_ratio="9:16",
        quality="final",
        duration_sec=5.0,
        fps=16,
        camera_motion="zoom_in",
        seed=123,
        filename_prefix="test_i2v",
    )
    assert i2v["4"]["inputs"]["image"] == "scene1.png"
    assert i2v["6"]["inputs"]["width"] == 720
    assert i2v["6"]["inputs"]["height"] == 1280
    assert (i2v["6"]["inputs"]["num_frames"] - 1) % 4 == 0
    assert "dolly zoom in" in i2v["5"]["inputs"]["positive_prompt"]
    assert i2v["7"]["inputs"]["steps"] == 24
    assert i2v["7"]["inputs"]["seed"] == 123

    s2v = comfy.build_s2v_workflow(
        image_name="avatar.png",
        audio_name="speech.wav",
        positive_prompt="friendly host speaking",
        negative_prompt="distorted",
        aspect_ratio="16:9",
        quality="draft",
        duration_sec=6.0,
        fps=16,
        seed=456,
        filename_prefix="test_s2v",
    )
    assert s2v["6"]["inputs"]["image"] == "avatar.png"
    assert s2v["7"]["inputs"]["audio"] == "speech.wav"
    assert s2v["9"]["inputs"]["width"] == 832
    assert s2v["9"]["inputs"]["height"] == 480
    assert s2v["10"]["inputs"]["steps"] == 6
    assert s2v["10"]["inputs"]["context_overlap"] == 16
    assert s2v["12"]["inputs"]["filename_prefix"] == "test_s2v"


def test_ass_subtitle_styles():
    words = [
        WordTiming("Merhaba", 0.0, 0.5),
        WordTiming("dünya", 0.5, 1.0),
        WordTiming("bu", 1.0, 1.2),
        WordTiming("bir", 1.2, 1.5),
        WordTiming("test", 1.5, 2.0),
    ]
    reels = build_ass_from_words(words, style="reels", width=720, height=1280)
    assert "[Script Info]" in reels
    assert r"{\c&H0000FFFF&\fscx110\fscy110}MERHABA{\r}" in reels

    yt = build_ass_from_words(words, style="youtube", width=1280, height=720)
    assert "Merhaba dünya bu bir test" in yt

    minimal = build_ass_from_words(words, style="minimal", width=768, height=768)
    assert "Dialogue: 0," in minimal

    assert build_ass_from_words(words, style="none", width=720, height=1280) == ""


def test_upload_and_mock_job_lifecycle():
    with TestClient(app) as client:
        # 1x1 valid PNG bytes
        png_bytes = (
            b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
            b"\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc\xf8\xcf\xc0"
            b"\x00\x00\x03\x01\x01\x00\x18\xdd\x8d\xb0\x00\x00\x00\x00IEND\xaeB`\x82"
        )
        up = client.post(
            "/api/upload",
            headers=HEADERS,
            files={"file": ("scene.png", png_bytes, "image/png")},
            data={"kind": "image"},
        )
        assert up.status_code == 200
        img_name = up.json()["filename"]

        job_resp = client.post(
            "/api/jobs",
            headers=HEADERS,
            json={
                "project_name": "Test Video",
                "aspect_ratio": "16:9",
                "quality": "draft",
                "fps": 16,
                "scenes": [
                    {
                        "id": "s1",
                        "image_filename": img_name,
                        "mode": "i2v",
                        "prompt": "gentle ocean waves",
                        "duration_sec": 3.0,
                        "transition": "fade",
                    }
                ],
                "subtitle_style": "none",
            },
        )
        assert job_resp.status_code == 200
        job_id = job_resp.json()["job_id"]

        final_status = None
        for _ in range(40):
            r = client.get(f"/api/jobs/{job_id}", headers=HEADERS)
            assert r.status_code == 200
            final_status = r.json()
            if final_status["status"] in {"completed", "failed"}:
                break
            time.sleep(0.1)

        assert final_status is not None
        assert final_status["status"] == "completed", final_status
        assert final_status["output_filename"] == f"{job_id}/final.mp4"

        file_resp = client.get(
            f"/api/files/outputs/{final_status['output_filename']}",
            headers=HEADERS,
        )
        assert file_resp.status_code == 200
        assert len(file_resp.content) > 0


def test_reconcile_workflow_handles_subdirs_and_missing_required():
    workflow = {
        "1": {
            "class_type": "WanVideoModelLoader",
            "inputs": {
                "model": "Wan2_2-I2V-A14B-HIGH_fp8_e4m3fn_scaled_KJ.safetensors",
                "attention_mode": "sageattn",
                "obsolete_param": 123,
            },
        },
        "7": {
            "class_type": "WanVideoSampler",
            "inputs": {
                "model": ["1", 0],
                "steps": 6,
            },
        },
    }
    object_info = {
        "WanVideoModelLoader": {
            "input": {
                "required": {
                    "model": [["I2V/Wan2_2-I2V-A14B-HIGH_fp8_e4m3fn_scaled_KJ.safetensors", "other.safetensors"]],
                    "base_precision": [["bf16", "fp16"]],
                    "attention_mode": [["sdpa", "flash_attn"]],
                },
                "optional": {},
            }
        },
        "WanVideoSampler": {
            "input": {
                "required": {
                    "model": ["WANVIDEOMODEL"],
                    "steps": ["INT", {"default": 20}],
                    "denoise_strength": ["FLOAT", {"default": 1.0}],
                },
                "optional": {},
            }
        },
    }

    reconciled = ComfyUIClient.reconcile_workflow(workflow, object_info)
    loader = reconciled["1"]["inputs"]
    assert loader["model"] == "I2V/Wan2_2-I2V-A14B-HIGH_fp8_e4m3fn_scaled_KJ.safetensors"
    assert loader["attention_mode"] == "sdpa"
    assert loader["base_precision"] == "bf16"
    assert "obsolete_param" not in loader

    sampler = reconciled["7"]["inputs"]
    assert sampler["model"] == ["1", 0]
    assert sampler["steps"] == 6
    assert sampler["denoise_strength"] == 1.0
