"use client";

import { useRef } from "react";
import {
  ArrowDown,
  ArrowUp,
  ImagePlus,
  Loader2,
  Mic,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { SceneItem, SceneMode, TransitionType } from "@/lib/types";

interface StoryboardEditorProps {
  scenes: SceneItem[];
  uploading: boolean;
  connected: boolean;
  onUploadImages: (files: FileList | File[]) => void;
  onUpdateScene: (id: string, patch: Partial<SceneItem>) => void;
  onMoveScene: (id: string, direction: "up" | "down") => void;
  onRemoveScene: (id: string) => void;
}

const CAMERA_OPTIONS = [
  { value: "static", label: "Sabit Kamera" },
  { value: "zoom_in", label: "Yavaş Yakınlaşma (Zoom In)" },
  { value: "zoom_out", label: "Yavaş Uzaklaşma (Zoom Out)" },
  { value: "pan_left", label: "Sola Kaydır (Pan Left)" },
  { value: "pan_right", label: "Sağa Kaydır (Pan Right)" },
  { value: "orbit", label: "Yörünge (Orbit)" },
  { value: "tilt_up", label: "Yukarı Eğ (Tilt Up)" },
  { value: "handheld", label: "Doğal El Kamerası" },
];

const TRANSITION_OPTIONS: Array<{ value: TransitionType; label: string }> = [
  { value: "fade", label: "Yumuşak Geçiş (Fade)" },
  { value: "dissolve", label: "Eritme (Dissolve)" },
  { value: "cut", label: "Keskin Kesim (Cut)" },
];

export function StoryboardEditor({
  scenes,
  uploading,
  connected,
  onUploadImages,
  onUpdateScene,
  onMoveScene,
  onRemoveScene,
}: StoryboardEditorProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!connected || uploading) return;
    if (e.dataTransfer.files?.length) {
      onUploadImages(e.dataTransfer.files);
    }
  };

  return (
    <section className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-zinc-100">
            Sahne Zaman Çizelgesi (Storyboard)
          </h2>
          <p className="text-xs text-zinc-400">
            Görselleri sıraya dizin; her sahneyi sinematik canlandırın veya sese göre konuşturun.
          </p>
        </div>
        <span className="rounded-full bg-zinc-800 px-2.5 py-1 text-xs font-medium text-zinc-300">
          {scenes.length} sahne
        </span>
      </div>

      {/* Dropzone */}
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDrop}
        onClick={() => connected && !uploading && inputRef.current?.click()}
        className={`mb-5 flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-4 py-7 text-center transition ${
          connected
            ? "border-zinc-700 bg-zinc-950/60 hover:border-violet-500/60 hover:bg-violet-500/5"
            : "cursor-not-allowed border-zinc-800 bg-zinc-950/40 opacity-60"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) {
              onUploadImages(e.target.files);
              e.target.value = "";
            }
          }}
        />
        {uploading ? (
          <Loader2 className="mb-2 h-7 w-7 animate-spin text-violet-400" />
        ) : (
          <ImagePlus className="mb-2 h-7 w-7 text-violet-400" />
        )}
        <p className="text-sm font-medium text-zinc-200">
          {uploading
            ? "Görseller yükleniyor..."
            : connected
              ? "Sahne görselleri eklemek için tıklayın veya sürükleyin"
              : "Görsel yüklemek için önce Colab GPU Worker'a bağlanın"}
        </p>
        <p className="mt-1 text-xs text-zinc-500">PNG, JPG, WebP — birden fazla görsel seçilebilir</p>
      </div>

      {/* Scene Cards */}
      {scenes.length === 0 ? (
        <div className="rounded-xl border border-zinc-800/70 bg-zinc-950/40 px-4 py-8 text-center text-xs text-zinc-500">
          Henüz sahne eklenmedi. Yukarıdaki alandan en az bir görsel yükleyin.
        </div>
      ) : (
        <div className="space-y-4">
          {scenes.map((scene, index) => (
            <div
              key={scene.id}
              className="rounded-xl border border-zinc-800 bg-zinc-950/75 p-4 transition hover:border-zinc-700"
            >
              <div className="flex flex-col gap-4 sm:flex-row">
                {/* Thumbnail */}
                <div className="relative h-32 w-full shrink-0 overflow-hidden rounded-lg bg-zinc-900 sm:w-44">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={scene.preview_url}
                    alt={scene.original_name}
                    className="h-full w-full object-cover"
                  />
                  <span className="absolute left-2 top-2 rounded-md bg-black/75 px-2 py-0.5 text-[11px] font-semibold text-white backdrop-blur">
                    #{index + 1}
                  </span>
                </div>

                {/* Controls */}
                <div className="flex-1 space-y-3">
                  {/* Top Row: Mode Toggle + Reorder/Delete */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex rounded-lg bg-zinc-900 p-0.5 ring-1 ring-zinc-800">
                      {(["i2v", "lipsync"] as SceneMode[]).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => onUpdateScene(scene.id, { mode })}
                          className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                            scene.mode === mode
                              ? mode === "i2v"
                                ? "bg-violet-600 text-white"
                                : "bg-fuchsia-600 text-white"
                              : "text-zinc-400 hover:text-zinc-200"
                          }`}
                        >
                          {mode === "i2v" ? (
                            <>
                              <Sparkles className="h-3 w-3" />
                              <span>Sinematik I2V</span>
                            </>
                          ) : (
                            <>
                              <Mic className="h-3 w-3" />
                              <span>Konuşan Karakter</span>
                            </>
                          )}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() => onMoveScene(scene.id, "up")}
                        title="Yukarı taşı"
                        className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={index === scenes.length - 1}
                        onClick={() => onMoveScene(scene.id, "down")}
                        title="Aşağı taşı"
                        className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveScene(scene.id)}
                        title="Sahneyi sil"
                        className="rounded-md p-1.5 text-zinc-400 hover:bg-rose-500/15 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Prompt */}
                  <div>
                    <textarea
                      rows={2}
                      value={scene.prompt}
                      onChange={(e) => onUpdateScene(scene.id, { prompt: e.target.value })}
                      placeholder={
                        scene.mode === "i2v"
                          ? "Sahne hareketini tarif edin (örn: rüzgarda sallanan saçlar, altın saat ışığı, sinematik hareket...)"
                          : "Konuşma ifadesi (örn: kameraya gülümseyerek doğal mimiklerle anlatıyor, stüdyo ışığı...)"
                      }
                      className="w-full resize-none rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none"
                    />
                  </div>

                  {/* Bottom Grid: Camera, Duration, Transition, Audio Slice */}
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-[10px] font-medium uppercase tracking-wide text-zinc-500">
                        Kamera
                      </label>
                      <select
                        value={scene.camera_motion}
                        onChange={(e) =>
                          onUpdateScene(scene.id, { camera_motion: e.target.value })
                        }
                        className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1.5 text-xs text-zinc-200 focus:border-violet-500 focus:outline-none"
                      >
                        {CAMERA_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-[10px] font-medium uppercase tracking-wide text-zinc-500">
                        Süre (sn)
                      </label>
                      <input
                        type="number"
                        min={2}
                        max={300}
                        step={0.5}
                        value={scene.duration_sec}
                        onChange={(e) =>
                          onUpdateScene(scene.id, {
                            duration_sec: Math.max(2, Number(e.target.value) || 5),
                          })
                        }
                        className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1.5 text-xs text-zinc-200 focus:border-violet-500 focus:outline-none"
                      />
                    </div>

                    <div className="col-span-2 sm:col-span-1">
                      <label className="mb-1 block text-[10px] font-medium uppercase tracking-wide text-zinc-500">
                        Geçiş
                      </label>
                      <select
                        value={scene.transition}
                        onChange={(e) =>
                          onUpdateScene(scene.id, {
                            transition: e.target.value as TransitionType,
                          })
                        }
                        className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1.5 text-xs text-zinc-200 focus:border-violet-500 focus:outline-none"
                      >
                        {TRANSITION_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {scene.mode === "lipsync" && (
                    <div className="grid grid-cols-2 gap-2 rounded-lg border border-fuchsia-500/20 bg-fuchsia-500/5 p-2.5">
                      <div>
                        <label className="mb-1 block text-[10px] text-fuchsia-300/80">
                          Ses Başlangıç (sn)
                        </label>
                        <input
                          type="number"
                          min={0}
                          step={0.1}
                          placeholder="0.0 (başından)"
                          value={scene.audio_start_sec ?? ""}
                          onChange={(e) =>
                            onUpdateScene(scene.id, {
                              audio_start_sec: e.target.value === "" ? null : Number(e.target.value),
                            })
                          }
                          className="w-full rounded-md border border-fuchsia-500/30 bg-zinc-950 px-2 py-1 text-xs text-zinc-200 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[10px] text-fuchsia-300/80">
                          Ses Bitiş (sn)
                        </label>
                        <input
                          type="number"
                          min={0.5}
                          step={0.1}
                          placeholder="Otomatik (sonuna)"
                          value={scene.audio_end_sec ?? ""}
                          onChange={(e) =>
                            onUpdateScene(scene.id, {
                              audio_end_sec: e.target.value === "" ? null : Number(e.target.value),
                            })
                          }
                          className="w-full rounded-md border border-fuchsia-500/30 bg-zinc-950 px-2 py-1 text-xs text-zinc-200 focus:outline-none"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
