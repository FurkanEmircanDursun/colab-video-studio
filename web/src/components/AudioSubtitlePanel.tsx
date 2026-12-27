"use client";

import { useRef } from "react";
import { Loader2, Mic, Music, Subtitles, Upload, X } from "lucide-react";
import type {
  AspectRatio,
  QualityPreset,
  SubtitleStyle,
  UploadedAudio,
} from "@/lib/types";

interface AudioSubtitlePanelProps {
  projectName: string;
  onProjectNameChange: (val: string) => void;
  aspectRatio: AspectRatio;
  onAspectRatioChange: (val: AspectRatio) => void;
  quality: QualityPreset;
  onQualityChange: (val: QualityPreset) => void;
  fps: number;
  onFpsChange: (val: number) => void;
  voice: UploadedAudio | null;
  music: UploadedAudio | null;
  uploadingVoice: boolean;
  uploadingMusic: boolean;
  connected: boolean;
  onUploadAudio: (file: File, kind: "voice" | "music") => void;
  onClearAudio: (kind: "voice" | "music") => void;
  musicVolume: number;
  onMusicVolumeChange: (val: number) => void;
  enableDucking: boolean;
  onEnableDuckingChange: (val: boolean) => void;
  subtitleStyle: SubtitleStyle;
  onSubtitleStyleChange: (val: SubtitleStyle) => void;
  subtitleLanguage: string;
  onSubtitleLanguageChange: (val: string) => void;
}

const ASPECT_OPTIONS: Array<{ value: AspectRatio; label: string; hint: string }> = [
  { value: "16:9", label: "16:9", hint: "YouTube" },
  { value: "9:16", label: "9:16", hint: "Reels / Shorts" },
  { value: "1:1", label: "1:1", hint: "Kare" },
];

const SUBTITLE_OPTIONS: Array<{ value: SubtitleStyle; label: string; desc: string }> = [
  { value: "reels", label: "Reels Vurgulu", desc: "Aktif kelime sarı vurgulu" },
  { value: "youtube", label: "YouTube", desc: "Alt kutulu klasik" },
  { value: "minimal", label: "Minimal", desc: "İnce kenarlıklı sade" },
  { value: "none", label: "Kapalı", desc: "Altyazı ekleme" },
];

export function AudioSubtitlePanel(props: AudioSubtitlePanelProps) {
  const voiceRef = useRef<HTMLInputElement | null>(null);
  const musicRef = useRef<HTMLInputElement | null>(null);

  return (
    <div className="space-y-4">
      {/* Project & Video Format */}
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5">
        <h2 className="mb-3 text-sm font-semibold text-zinc-100">
          Proje & Video Formatı
        </h2>

        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-xs text-zinc-400">Proje Adı</label>
            <input
              type="text"
              value={props.projectName}
              onChange={(e) => props.onProjectNameChange(e.target.value)}
              placeholder="Örn: Tanıtım Videosu #1"
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-violet-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs text-zinc-400">En-Boy Oranı</label>
            <div className="grid grid-cols-3 gap-2">
              {ASPECT_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => props.onAspectRatioChange(opt.value)}
                  className={`rounded-xl border px-2 py-2.5 text-center transition ${
                    props.aspectRatio === opt.value
                      ? "border-violet-500 bg-violet-500/15 text-violet-100"
                      : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                  }`}
                >
                  <div className="text-xs font-semibold">{opt.label}</div>
                  <div className="text-[10px] opacity-70">{opt.hint}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1.5 block text-xs text-zinc-400">Kalite Modu</label>
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-zinc-950 p-1 ring-1 ring-zinc-800">
                <button
                  type="button"
                  onClick={() => props.onQualityChange("draft")}
                  className={`rounded-md py-1.5 text-xs font-medium transition ${
                    props.quality === "draft"
                      ? "bg-violet-600 text-white"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  Taslak
                </button>
                <button
                  type="button"
                  onClick={() => props.onQualityChange("final")}
                  className={`rounded-md py-1.5 text-xs font-medium transition ${
                    props.quality === "final"
                      ? "bg-violet-600 text-white"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  Final HD
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs text-zinc-400">Kare Hızı (FPS)</label>
              <select
                value={props.fps}
                onChange={(e) => props.onFpsChange(Number(e.target.value))}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-200 focus:border-violet-500 focus:outline-none"
              >
                <option value={16}>16 FPS (Doğal Wan Hızı)</option>
                <option value={24}>24 FPS (Sinematik)</option>
                <option value={30}>30 FPS (Sosyal Medya)</option>
              </select>
            </div>
          </div>
        </div>
      </section>

      {/* Voice & Background Music */}
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5">
        <h2 className="mb-3 text-sm font-semibold text-zinc-100">
          Seslendirme & Arka Plan Müziği
        </h2>

        <div className="space-y-4">
          {/* Voice */}
          <div>
            <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-zinc-300">
              <Mic className="h-3.5 w-3.5 text-fuchsia-400" />
              <span>Ana Seslendirme (Konuşma / Lip-Sync)</span>
            </div>
            <input
              ref={voiceRef}
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  props.onUploadAudio(file, "voice");
                  e.target.value = "";
                }
              }}
            />
            {props.voice ? (
              <div className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-950 p-3">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate font-medium text-zinc-200">
                    {props.voice.original_name}
                  </span>
                  <div className="flex items-center gap-2">
                    {props.voice.duration_sec !== null && (
                      <span className="text-[11px] text-zinc-500">
                        {props.voice.duration_sec.toFixed(1)} sn
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => props.onClearAudio("voice")}
                      className="rounded p-0.5 text-zinc-500 hover:text-rose-400"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <audio controls src={props.voice.preview_url} className="h-8 w-full" />
              </div>
            ) : (
              <button
                type="button"
                disabled={!props.connected || props.uploadingVoice}
                onClick={() => voiceRef.current?.click()}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-700 bg-zinc-950/60 px-3 py-3 text-xs text-zinc-300 transition hover:border-fuchsia-500/60 hover:bg-fuchsia-500/5 disabled:opacity-50"
              >
                {props.uploadingVoice ? (
                  <Loader2 className="h-4 w-4 animate-spin text-fuchsia-400" />
                ) : (
                  <Upload className="h-4 w-4 text-fuchsia-400" />
                )}
                <span>Ses dosyası yükle (MP3, WAV, M4A)</span>
              </button>
            )}
          </div>

          {/* Music */}
          <div>
            <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-zinc-300">
              <Music className="h-3.5 w-3.5 text-cyan-400" />
              <span>Arka Plan Müziği (Opsiyonel)</span>
            </div>
            <input
              ref={musicRef}
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  props.onUploadAudio(file, "music");
                  e.target.value = "";
                }
              }}
            />
            {props.music ? (
              <div className="space-y-2.5 rounded-xl border border-zinc-800 bg-zinc-950 p-3">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate font-medium text-zinc-200">
                    {props.music.original_name}
                  </span>
                  <button
                    type="button"
                    onClick={() => props.onClearAudio("music")}
                    className="rounded p-0.5 text-zinc-500 hover:text-rose-400"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <audio controls src={props.music.preview_url} className="h-8 w-full" />
              </div>
            ) : (
              <button
                type="button"
                disabled={!props.connected || props.uploadingMusic}
                onClick={() => musicRef.current?.click()}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-700 bg-zinc-950/60 px-3 py-3 text-xs text-zinc-300 transition hover:border-cyan-500/60 hover:bg-cyan-500/5 disabled:opacity-50"
              >
                {props.uploadingMusic ? (
                  <Loader2 className="h-4 w-4 animate-spin text-cyan-400" />
                ) : (
                  <Upload className="h-4 w-4 text-cyan-400" />
                )}
                <span>Müzik dosyası yükle (MP3, WAV)</span>
              </button>
            )}

            <div className="mt-3 space-y-2 rounded-xl border border-zinc-800/80 bg-zinc-950/50 p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-400">Müzik Seviyesi</span>
                <span className="tabular-nums text-zinc-200">
                  %{Math.round(props.musicVolume * 100)}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={props.musicVolume}
                onChange={(e) => props.onMusicVolumeChange(Number(e.target.value))}
                className="w-full accent-violet-500"
              />
              <label className="flex cursor-pointer items-center justify-between pt-1 text-xs">
                <span className="text-zinc-300">Auto-Ducking (Konuşurken müziği kıs)</span>
                <input
                  type="checkbox"
                  checked={props.enableDucking}
                  onChange={(e) => props.onEnableDuckingChange(e.target.checked)}
                  className="h-4 w-4 rounded accent-violet-500"
                />
              </label>
            </div>
          </div>
        </div>
      </section>

      {/* Whisper Subtitles */}
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5">
        <div className="mb-3 flex items-center gap-2">
          <Subtitles className="h-4 w-4 text-amber-400" />
          <h2 className="text-sm font-semibold text-zinc-100">
            Otomatik Altyazı (Faster-Whisper)
          </h2>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {SUBTITLE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => props.onSubtitleStyleChange(opt.value)}
              className={`rounded-xl border px-3 py-2 text-left transition ${
                props.subtitleStyle === opt.value
                  ? "border-amber-500/70 bg-amber-500/10 text-amber-100"
                  : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
              }`}
            >
              <div className="text-xs font-semibold">{opt.label}</div>
              <div className="text-[10px] opacity-70">{opt.desc}</div>
            </button>
          ))}
        </div>

        {props.subtitleStyle !== "none" && (
          <div className="mt-3">
            <label className="mb-1 block text-xs text-zinc-400">Dil</label>
            <select
              value={props.subtitleLanguage}
              onChange={(e) => props.onSubtitleLanguageChange(e.target.value)}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-200 focus:border-violet-500 focus:outline-none"
            >
              <option value="">Otomatik Algıla</option>
              <option value="tr">Türkçe (TR)</option>
              <option value="en">İngilizce (EN)</option>
              <option value="de">Almanca (DE)</option>
              <option value="fr">Fransızca (FR)</option>
              <option value="es">İspanyolca (ES)</option>
            </select>
          </div>
        )}
      </section>
    </div>
  );
}
