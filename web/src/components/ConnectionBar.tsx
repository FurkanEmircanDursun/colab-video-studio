"use client";

import { useState } from "react";
import {
  Activity,
  CheckCircle2,
  Cpu,
  Film,
  HelpCircle,
  Loader2,
  Plug,
  Settings2,
  X,
} from "lucide-react";
import type { HealthResponse, WorkerCredentials } from "@/lib/types";

interface ConnectionBarProps {
  credentials: WorkerCredentials;
  health: HealthResponse | null;
  connecting: boolean;
  connectionError: string | null;
  activeTab: "studio" | "gallery";
  onTabChange: (tab: "studio" | "gallery") => void;
  onSaveAndConnect: (creds: WorkerCredentials) => void;
}

export function ConnectionBar({
  credentials,
  health,
  connecting,
  connectionError,
  activeTab,
  onTabChange,
  onSaveAndConnect,
}: ConnectionBarProps) {
  const [showSettings, setShowSettings] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [urlDraft, setUrlDraft] = useState(credentials.workerUrl);
  const [tokenDraft, setTokenDraft] = useState(credentials.apiToken);

  const usedVram = health ? Math.max(0, health.vram_total_gb - health.vram_free_gb) : 0;
  const vramPct =
    health && health.vram_total_gb > 0
      ? Math.min(100, Math.round((usedVram / health.vram_total_gb) * 100))
      : 0;

  const openSettings = () => {
    setUrlDraft(credentials.workerUrl);
    setTokenDraft(credentials.apiToken);
    setShowSettings((prev) => !prev);
  };

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Brand + Nav */}
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 shadow-lg shadow-violet-500/20">
                <Film className="h-5 w-5 text-white" />
              </div>
              <div>
                <h1 className="text-sm font-semibold tracking-tight text-zinc-100">
                  Colab Video Studio
                </h1>
                <p className="text-[11px] text-zinc-500">Wan 2.2 · InfiniteTalk · Whisper</p>
              </div>
            </div>

            <nav className="flex items-center gap-1 rounded-lg bg-zinc-900/80 p-1 ring-1 ring-zinc-800">
              <button
                type="button"
                onClick={() => onTabChange("studio")}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  activeTab === "studio"
                    ? "bg-violet-600 text-white shadow-sm"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                Stüdyo
              </button>
              <button
                type="button"
                onClick={() => onTabChange("gallery")}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  activeTab === "gallery"
                    ? "bg-violet-600 text-white shadow-sm"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                Galeri & Projeler
              </button>
            </nav>
          </div>

          {/* Right GPU Status & Controls */}
          <div className="flex items-center gap-2.5">
            {health ? (
              <div className="hidden items-center gap-3 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-1.5 md:flex">
                <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-300">
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                  </span>
                  <Cpu className="h-3.5 w-3.5" />
                  <span>{health.gpu_name}</span>
                </div>
                {health.vram_total_gb > 0 && (
                  <div className="flex items-center gap-2 border-l border-emerald-500/25 pl-3">
                    <div className="h-1.5 w-16 overflow-hidden rounded-full bg-zinc-800">
                      <div
                        className="h-full rounded-full bg-emerald-400 transition-all"
                        style={{ width: `${vramPct}%` }}
                      />
                    </div>
                    <span className="text-[11px] tabular-nums text-emerald-200/80">
                      {usedVram.toFixed(1)}/{health.vram_total_gb} GB
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <div className="hidden items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900/70 px-3 py-1.5 text-xs text-zinc-400 sm:flex">
                <Activity className="h-3.5 w-3.5 text-zinc-500" />
                <span>{connecting ? "Bağlanıyor..." : "GPU Bağlı Değil"}</span>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(true)}
              className="flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-zinc-700 hover:bg-zinc-800"
            >
              <HelpCircle className="h-3.5 w-3.5 text-violet-400" />
              <span className="hidden sm:inline">Colab Rehberi</span>
            </button>

            <button
              type="button"
              onClick={openSettings}
              className="flex items-center gap-1.5 rounded-lg border border-violet-500/40 bg-violet-500/10 px-3 py-1.5 text-xs font-medium text-violet-200 transition hover:bg-violet-500/20"
            >
              <Settings2 className="h-3.5 w-3.5" />
              <span>Bağlantı Ayarları</span>
            </button>
          </div>
        </div>

        {/* Collapsible Settings Drawer */}
        {showSettings && (
          <div className="border-t border-zinc-800 bg-zinc-900/95">
            <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end">
                <div className="md:col-span-5">
                  <label className="mb-1 block text-xs font-medium text-zinc-400">
                    Colab Worker URL (Cloudflare Tunnel veya localhost)
                  </label>
                  <input
                    type="text"
                    value={urlDraft}
                    onChange={(e) => setUrlDraft(e.target.value)}
                    placeholder="https://ornek-adres.trycloudflare.com"
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-violet-500 focus:outline-none"
                  />
                </div>
                <div className="md:col-span-4">
                  <label className="mb-1 block text-xs font-medium text-zinc-400">
                    API Token
                  </label>
                  <input
                    type="password"
                    value={tokenDraft}
                    onChange={(e) => setTokenDraft(e.target.value)}
                    placeholder="Colab çıktısındaki güvenlik anahtarı"
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-violet-500 focus:outline-none"
                  />
                </div>
                <div className="flex gap-2 md:col-span-3">
                  <button
                    type="button"
                    disabled={connecting}
                    onClick={() =>
                      onSaveAndConnect({ workerUrl: urlDraft, apiToken: tokenDraft })
                    }
                    className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-violet-500 disabled:opacity-50"
                  >
                    {connecting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Plug className="h-4 w-4" />
                    )}
                    <span>Kaydet & Test Et</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowSettings(false)}
                    className="rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm text-zinc-300 hover:bg-zinc-700"
                  >
                    Kapat
                  </button>
                </div>
              </div>

              {connectionError && (
                <p className="mt-2.5 text-xs text-rose-400">Hata: {connectionError}</p>
              )}
              {health && !connectionError && (
                <p className="mt-2.5 flex items-center gap-1.5 text-xs text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>
                    Bağlantı başarılı — {health.gpu_name} · ComfyUI:{" "}
                    {health.comfyui_connected ? "Hazır" : "Bekleniyor"} · Drive:{" "}
                    {health.drive_mounted ? "Bağlı" : "Yerel Disk"}
                    {health.mock_mode ? " (TEST / MOCK MODU)" : ""}
                  </span>
                </p>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Colab Quick Start Guide Modal */}
      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-zinc-100">
                Colab GPU Worker Nasıl Başlatılır?
              </h2>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ol className="space-y-3 text-sm text-zinc-300">
              <li className="flex gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-violet-600/20 text-xs font-semibold text-violet-300">
                  1
                </span>
                <span>
                  Repodaki <code className="rounded bg-zinc-800 px-1.5 py-0.5 text-xs">colab/Colab_Video_Studio.ipynb</code> dosyasını Google Colab&apos;a yükleyin.
                </span>
              </li>
              <li className="flex gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-violet-600/20 text-xs font-semibold text-violet-300">
                  2
                </span>
                <span>
                  Üst menüden <strong>Çalışma zamanı → Türü değiştir → A100 veya H100 GPU</strong> seçin.
                </span>
              </li>
              <li className="flex gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-violet-600/20 text-xs font-semibold text-violet-300">
                  3
                </span>
                <span>
                  Hücreleri sırayla çalıştırın. Son hücre ekrana{" "}
                  <strong>Worker URL</strong> ve <strong>API Token</strong> yazdıracaktır.
                </span>
              </li>
              <li className="flex gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-violet-600/20 text-xs font-semibold text-violet-300">
                  4
                </span>
                <span>
                  Bu iki değeri sağ üstteki <strong>Bağlantı Ayarları</strong> paneline yapıştırıp{" "}
                  <strong>Kaydet &amp; Test Et</strong> butonuna tıklayın.
                </span>
              </li>
            </ol>
            <div className="mt-5 rounded-xl border border-zinc-800 bg-zinc-950/70 p-3 text-xs text-zinc-400">
              İpucu: Yerel bilgisayarda GPU olmadan test etmek için worker&apos;ı{" "}
              <code className="text-zinc-200">MOCK_MODE=1</code> ile çalıştırıp URL olarak{" "}
              <code className="text-zinc-200">http://localhost:8000</code> ve Token olarak{" "}
              <code className="text-zinc-200">dev-token</code> girebilirsiniz.
            </div>
          </div>
        </div>
      )}
    </>
  );
}
