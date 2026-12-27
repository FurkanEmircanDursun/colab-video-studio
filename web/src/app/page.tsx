"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Play, Sparkles } from "lucide-react";
import { AudioSubtitlePanel } from "@/components/AudioSubtitlePanel";
import { ConnectionBar } from "@/components/ConnectionBar";
import { GalleryView } from "@/components/GalleryView";
import { RenderMonitor } from "@/components/RenderMonitor";
import { StoryboardEditor } from "@/components/StoryboardEditor";
import { loadCredentials, saveCredentials, WorkerApiClient } from "@/lib/api";
import type {
  AspectRatio,
  HealthResponse,
  JobStatus,
  QualityPreset,
  SceneItem,
  SubtitleStyle,
  UploadedAudio,
  WorkerCredentials,
} from "@/lib/types";

export default function StudioPage() {
  const [activeTab, setActiveTab] = useState<"studio" | "gallery">("studio");
  const [credentials, setCredentials] = useState<WorkerCredentials>({
    workerUrl: "",
    apiToken: "",
  });
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);

  // Studio state
  const [projectName, setProjectName] = useState("Yeni AI Video Projesi");
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>("9:16");
  const [quality, setQuality] = useState<QualityPreset>("draft");
  const [fps, setFps] = useState(16);
  const [scenes, setScenes] = useState<SceneItem[]>([]);
  const [voice, setVoice] = useState<UploadedAudio | null>(null);
  const [music, setMusic] = useState<UploadedAudio | null>(null);
  const [musicVolume, setMusicVolume] = useState(0.25);
  const [enableDucking, setEnableDucking] = useState(true);
  const [subtitleStyle, setSubtitleStyle] = useState<SubtitleStyle>("reels");
  const [subtitleLanguage, setSubtitleLanguage] = useState("tr");

  const [uploadingImages, setUploadingImages] = useState(false);
  const [uploadingVoice, setUploadingVoice] = useState(false);
  const [uploadingMusic, setUploadingMusic] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [activeJob, setActiveJob] = useState<JobStatus | null>(null);

  const unsubscribeRef = useRef<(() => void) | null>(null);

  const client = useMemo(() => {
    if (!credentials.workerUrl.trim() || !credentials.apiToken.trim()) return null;
    return new WorkerApiClient(credentials.workerUrl, credentials.apiToken);
  }, [credentials.workerUrl, credentials.apiToken]);

  const testConnection = useCallback(async (creds: WorkerCredentials) => {
    if (!creds.workerUrl.trim() || !creds.apiToken.trim()) {
      setHealth(null);
      setConnectionError("Worker URL ve API Token zorunludur.");
      return;
    }
    setConnecting(true);
    setConnectionError(null);
    try {
      const api = new WorkerApiClient(creds.workerUrl, creds.apiToken);
      const res = await api.health();
      setHealth(res);
    } catch (err) {
      setHealth(null);
      setConnectionError(
        err instanceof Error ? err.message : "Colab Worker'a bağlanılamadı.",
      );
    } finally {
      setConnecting(false);
    }
  }, []);

  useEffect(() => {
    const saved = loadCredentials();
    if (saved.workerUrl && saved.apiToken) {
      setCredentials(saved);
      void testConnection(saved);
    }
    return () => {
      unsubscribeRef.current?.();
    };
  }, [testConnection]);

  const handleSaveAndConnect = (creds: WorkerCredentials) => {
    saveCredentials(creds);
    setCredentials(creds);
    void testConnection(creds);
  };

  const handleUploadImages = async (files: FileList | File[]) => {
    if (!client) return;
    setUploadingImages(true);
    setFormError(null);
    try {
      const list = Array.from(files);
      const created: SceneItem[] = [];
      for (const file of list) {
        const res = await client.uploadFile(file, "image");
        created.push({
          id: `scene_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          image_filename: res.filename,
          original_name: res.original_name,
          preview_url: client.buildFileUrl("uploads", res.filename),
          mode: "i2v",
          prompt: "",
          negative_prompt: "blurry, distorted, low quality, watermark, text",
          camera_motion: "zoom_in",
          duration_sec: 5,
          audio_start_sec: null,
          audio_end_sec: null,
          transition: "fade",
          seed: -1,
        });
      }
      setScenes((prev) => [...prev, ...created]);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Görsel yüklenemedi.");
    } finally {
      setUploadingImages(false);
    }
  };

  const handleUploadAudio = async (file: File, kind: "voice" | "music") => {
    if (!client) return;
    setFormError(null);
    if (kind === "voice") setUploadingVoice(true);
    else setUploadingMusic(true);

    try {
      const res = await client.uploadFile(file, kind);
      const uploaded: UploadedAudio = {
        filename: res.filename,
        original_name: res.original_name,
        duration_sec: res.duration_sec,
        preview_url: client.buildFileUrl("uploads", res.filename),
      };
      if (kind === "voice") setVoice(uploaded);
      else setMusic(uploaded);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Ses dosyası yüklenemedi.");
    } finally {
      if (kind === "voice") setUploadingVoice(false);
      else setUploadingMusic(false);
    }
  };

  const handleUpdateScene = (id: string, patch: Partial<SceneItem>) => {
    setScenes((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const handleMoveScene = (id: string, direction: "up" | "down") => {
    setScenes((prev) => {
      const idx = prev.findIndex((s) => s.id === id);
      if (idx === -1) return prev;
      const target = direction === "up" ? idx - 1 : idx + 1;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const handleRemoveScene = (id: string) => {
    setScenes((prev) => prev.filter((s) => s.id !== id));
  };

  const handleStartRender = async () => {
    setFormError(null);
    if (!client || !health) {
      setFormError("Lütfen önce sağ üstten Colab GPU Worker bağlantısını kurun.");
      return;
    }
    if (scenes.length === 0) {
      setFormError("Üretim başlatmak için en az 1 sahne görseli ekleyin.");
      return;
    }
    const needsVoice = scenes.some((s) => s.mode === "lipsync");
    if (needsVoice && !voice) {
      setFormError(
        "Konuşan Karakter (Lip-Sync) modunda en az bir sahne var; lütfen ana seslendirme dosyasını yükleyin.",
      );
      return;
    }

    setSubmitting(true);
    try {
      const created = await client.createJob({
        project_name: projectName.trim() || "Yeni Proje",
        aspect_ratio: aspectRatio,
        quality,
        fps,
        scenes: scenes.map((s) => ({
          id: s.id,
          image_filename: s.image_filename,
          mode: s.mode,
          prompt: s.prompt,
          negative_prompt: s.negative_prompt,
          camera_motion: s.camera_motion,
          duration_sec: s.duration_sec,
          audio_start_sec: s.audio_start_sec,
          audio_end_sec: s.audio_end_sec,
          transition: s.transition,
          seed: s.seed,
        })),
        voice_filename: voice?.filename ?? null,
        music_filename: music?.filename ?? null,
        music_volume: musicVolume,
        enable_ducking: enableDucking,
        subtitle_style: subtitleStyle,
        subtitle_language: subtitleLanguage || null,
      });

      setActiveJob(created);
      unsubscribeRef.current?.();
      unsubscribeRef.current = client.subscribeToJob(created.job_id, (updated) => {
        setActiveJob(updated);
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Üretim başlatılamadı.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelJob = async (jobId: string) => {
    if (!client) return;
    try {
      const res = await client.cancelJob(jobId);
      setActiveJob(res);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "İptal edilemedi.");
    }
  };

  const totalDuration = scenes.reduce((sum, s) => sum + s.duration_sec, 0);

  return (
    <div className="min-h-screen bg-zinc-950">
      <ConnectionBar
        credentials={credentials}
        health={health}
        connecting={connecting}
        connectionError={connectionError}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onSaveAndConnect={handleSaveAndConnect}
      />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {activeTab === "gallery" ? (
          <GalleryView client={client} />
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left Column: Storyboard + Render Monitor */}
            <div className="space-y-6 lg:col-span-8">
              {!health && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-violet-500/30 bg-violet-500/10 p-4">
                  <div className="flex items-center gap-3">
                    <Sparkles className="h-5 w-5 shrink-0 text-violet-300" />
                    <div className="text-xs text-violet-100">
                      <p className="font-semibold">Colab GPU Worker bağlantısı bekleniyor</p>
                      <p className="text-violet-200/75">
                        A100/H100 notebook&apos;unuzu başlatıp Worker URL ve Token bilgisini sağ
                        üstteki Bağlantı Ayarları paneline yapıştırın.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <StoryboardEditor
                scenes={scenes}
                uploading={uploadingImages}
                connected={Boolean(health)}
                onUploadImages={handleUploadImages}
                onUpdateScene={handleUpdateScene}
                onMoveScene={handleMoveScene}
                onRemoveScene={handleRemoveScene}
              />

              <RenderMonitor job={activeJob} client={client} onCancel={handleCancelJob} />
            </div>

            {/* Right Column: Settings, Audio, Subtitles & Generate CTA */}
            <div className="space-y-4 lg:col-span-4">
              <AudioSubtitlePanel
                projectName={projectName}
                onProjectNameChange={setProjectName}
                aspectRatio={aspectRatio}
                onAspectRatioChange={setAspectRatio}
                quality={quality}
                onQualityChange={setQuality}
                fps={fps}
                onFpsChange={setFps}
                voice={voice}
                music={music}
                uploadingVoice={uploadingVoice}
                uploadingMusic={uploadingMusic}
                connected={Boolean(health)}
                onUploadAudio={handleUploadAudio}
                onClearAudio={(kind) => (kind === "voice" ? setVoice(null) : setMusic(null))}
                musicVolume={musicVolume}
                onMusicVolumeChange={setMusicVolume}
                enableDucking={enableDucking}
                onEnableDuckingChange={setEnableDucking}
                subtitleStyle={subtitleStyle}
                onSubtitleStyleChange={setSubtitleStyle}
                subtitleLanguage={subtitleLanguage}
                onSubtitleLanguageChange={setSubtitleLanguage}
              />

              <div className="sticky bottom-4 rounded-2xl border border-zinc-800 bg-zinc-900/95 p-4 shadow-2xl backdrop-blur">
                <div className="mb-3 flex items-center justify-between text-xs text-zinc-400">
                  <span>Tahmini Süre: {totalDuration.toFixed(1)} sn</span>
                  <span>
                    {aspectRatio} · {quality === "draft" ? "Taslak" : "Final HD"}
                  </span>
                </div>

                {formError && (
                  <p className="mb-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                    {formError}
                  </p>
                )}

                <button
                  type="button"
                  disabled={submitting || !health || scenes.length === 0}
                  onClick={handleStartRender}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-violet-600/25 transition hover:from-violet-500 hover:to-fuchsia-500 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Play className="h-4 w-4 fill-current" />
                  )}
                  <span>{submitting ? "Başlatılıyor..." : "Videoyu Üret"}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
