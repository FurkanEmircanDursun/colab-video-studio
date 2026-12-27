"use client";

import {
  AlertCircle,
  CheckCircle2,
  Download,
  Loader2,
  Square,
  XCircle,
} from "lucide-react";
import type { WorkerApiClient } from "@/lib/api";
import type { JobStatus } from "@/lib/types";

interface RenderMonitorProps {
  job: JobStatus | null;
  client: WorkerApiClient | null;
  onCancel: (jobId: string) => void;
}

export function RenderMonitor({ job, client, onCancel }: RenderMonitorProps) {
  if (!job) return null;

  const isRunning = job.status === "queued" || job.status === "running";
  const outputUrl =
    job.status === "completed" && job.output_filename && client
      ? client.buildFileUrl("outputs", job.output_filename)
      : null;

  return (
    <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {isRunning && <Loader2 className="h-4 w-4 animate-spin text-violet-400" />}
          {job.status === "completed" && (
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          )}
          {job.status === "failed" && <AlertCircle className="h-4 w-4 text-rose-400" />}
          {job.status === "cancelled" && <XCircle className="h-4 w-4 text-amber-400" />}
          <h3 className="text-sm font-semibold text-zinc-100">
            {job.project_name} — {job.stage}
          </h3>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs tabular-nums text-zinc-400">
            Sahne {job.current_scene_index}/{job.total_scenes} · %{Math.round(job.progress)}
          </span>
          {isRunning && (
            <button
              type="button"
              onClick={() => onCancel(job.job_id)}
              className="flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
            >
              <Square className="h-3 w-3" />
              <span>İptal</span>
            </button>
          )}
        </div>
      </div>

      {/* Progress Bar */}
      <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            job.status === "completed"
              ? "bg-emerald-500"
              : job.status === "failed"
                ? "bg-rose-500"
                : job.status === "cancelled"
                  ? "bg-amber-500"
                  : "bg-gradient-to-r from-violet-500 to-fuchsia-500"
          }`}
          style={{ width: `${Math.max(2, job.progress)}%` }}
        />
      </div>

      <p className="mt-2 text-xs text-zinc-400">{job.message}</p>

      {job.error && (
        <div className="mt-3 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
          {job.error}
        </div>
      )}

      {outputUrl && (
        <div className="mt-4 space-y-3">
          <div className="overflow-hidden rounded-xl border border-zinc-800 bg-black">
            <video controls src={outputUrl} className="max-h-[460px] w-full" />
          </div>
          <a
            href={outputUrl}
            download={`${job.project_name.replace(/\s+/g, "_")}.mp4`}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500"
          >
            <Download className="h-4 w-4" />
            <span>Final MP4 İndir</span>
          </a>
        </div>
      )}
    </section>
  );
}
