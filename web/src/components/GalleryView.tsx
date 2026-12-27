"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  Loader2,
  RefreshCw,
} from "lucide-react";
import type { WorkerApiClient } from "@/lib/api";
import type { JobStatus } from "@/lib/types";

interface GalleryViewProps {
  client: WorkerApiClient | null;
}

export function GalleryView({ client }: GalleryViewProps) {
  const [jobs, setJobs] = useState<JobStatus[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchJobs = useCallback(async () => {
    if (!client) return;
    setLoading(true);
    setError(null);
    try {
      const list = await client.listJobs();
      setJobs(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Projeler yüklenemedi.");
    } finally {
      setLoading(false);
    }
  }, [client]);

  useEffect(() => {
    fetchJobs();
  }, [fetchJobs]);

  if (!client) {
    return (
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-10 text-center text-sm text-zinc-400">
        Kaydedilmiş projeleri görmek için önce sağ üstten Colab GPU Worker&apos;a bağlanın.
      </div>
    );
  }

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-zinc-100">Galeri & Projeler</h2>
          <p className="text-xs text-zinc-400">
            Google Drive üzerinde saklanan tüm üretim geçmişiniz ve final MP4 çıktıları.
          </p>
        </div>
        <button
          type="button"
          onClick={fetchJobs}
          disabled={loading}
          className="flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800 disabled:opacity-50"
        >
          {loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" />
          )}
          <span>Yenile</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
          {error}
        </div>
      )}

      {jobs.length === 0 && !loading ? (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-10 text-center text-sm text-zinc-500">
          Henüz üretilmiş video yok. Stüdyo sekmesinden ilk videonuzu oluşturun.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {jobs.map((job) => {
            const videoUrl =
              job.status === "completed" && job.output_filename
                ? client.buildFileUrl("outputs", job.output_filename)
                : null;
            return (
              <div
                key={job.job_id}
                className="flex flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/60"
              >
                <div className="flex aspect-video items-center justify-center bg-black">
                  {videoUrl ? (
                    <video controls src={videoUrl} className="h-full w-full object-contain" />
                  ) : (
                    <div className="flex flex-col items-center gap-2 text-xs text-zinc-500">
                      {job.status === "failed" ? (
                        <AlertCircle className="h-6 w-6 text-rose-400" />
                      ) : (
                        <Clock className="h-6 w-6 text-zinc-600" />
                      )}
                      <span>{job.stage}</span>
                    </div>
                  )}
                </div>

                <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="truncate text-sm font-semibold text-zinc-100">
                        {job.project_name}
                      </h3>
                      {job.status === "completed" && (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                      )}
                    </div>
                    <p className="mt-1 text-[11px] text-zinc-500">
                      {new Date(job.created_at).toLocaleString("tr-TR")} · {job.total_scenes} sahne
                    </p>
                    {job.error && (
                      <p className="mt-1.5 line-clamp-2 text-[11px] text-rose-400">
                        {job.error}
                      </p>
                    )}
                  </div>

                  {videoUrl && (
                    <a
                      href={videoUrl}
                      download={`${job.project_name.replace(/\s+/g, "_")}.mp4`}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-violet-600 hover:text-white"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>MP4 İndir</span>
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
