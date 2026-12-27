export type AspectRatio = "16:9" | "9:16" | "1:1";
export type SceneMode = "i2v" | "lipsync";
export type QualityPreset = "draft" | "final";
export type TransitionType = "cut" | "fade" | "dissolve";
export type SubtitleStyle = "reels" | "youtube" | "minimal" | "none";
export type JobState = "queued" | "running" | "completed" | "failed" | "cancelled";

export interface SceneItem {
  id: string;
  image_filename: string;
  original_name: string;
  preview_url: string;
  mode: SceneMode;
  prompt: string;
  negative_prompt: string;
  camera_motion: string;
  duration_sec: number;
  audio_start_sec: number | null;
  audio_end_sec: number | null;
  transition: TransitionType;
  seed: number;
}

export interface UploadedAudio {
  filename: string;
  original_name: string;
  duration_sec: number | null;
  preview_url: string;
}

export interface RenderJobPayload {
  project_name: string;
  aspect_ratio: AspectRatio;
  quality: QualityPreset;
  fps: number;
  scenes: Array<{
    id: string;
    image_filename: string;
    mode: SceneMode;
    prompt: string;
    negative_prompt: string;
    camera_motion: string;
    duration_sec: number;
    audio_start_sec: number | null;
    audio_end_sec: number | null;
    transition: TransitionType;
    seed: number;
  }>;
  voice_filename: string | null;
  music_filename: string | null;
  music_volume: number;
  enable_ducking: boolean;
  subtitle_style: SubtitleStyle;
  subtitle_language: string | null;
}

export interface JobStatus {
  job_id: string;
  project_name: string;
  status: JobState;
  progress: number;
  stage: string;
  current_scene_index: number;
  total_scenes: number;
  message: string;
  output_filename: string | null;
  created_at: string;
  updated_at: string;
  error: string | null;
}

export interface HealthResponse {
  status: string;
  gpu_name: string;
  vram_total_gb: number;
  vram_free_gb: number;
  comfyui_connected: boolean;
  drive_mounted: boolean;
  mock_mode: boolean;
}

export interface UploadResponse {
  filename: string;
  original_name: string;
  kind: "image" | "voice" | "music";
  size_bytes: number;
  duration_sec: number | null;
  url: string;
}

export interface WorkerCredentials {
  workerUrl: string;
  apiToken: string;
}
