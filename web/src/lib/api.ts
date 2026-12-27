import type {
  HealthResponse,
  JobStatus,
  RenderJobPayload,
  UploadResponse,
  WorkerCredentials,
} from "./types";

const STORAGE_KEY = "colab_video_studio_connection_v1";

export function normalizeWorkerUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, "");
}

export function loadCredentials(): WorkerCredentials {
  if (typeof window === "undefined") {
    return { workerUrl: "", apiToken: "" };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { workerUrl: "", apiToken: "" };
    const parsed = JSON.parse(raw) as Partial<WorkerCredentials>;
    return {
      workerUrl: typeof parsed.workerUrl === "string" ? parsed.workerUrl : "",
      apiToken: typeof parsed.apiToken === "string" ? parsed.apiToken : "",
    };
  } catch {
    return { workerUrl: "", apiToken: "" };
  }
}

export function saveCredentials(creds: WorkerCredentials): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      workerUrl: normalizeWorkerUrl(creds.workerUrl),
      apiToken: creds.apiToken.trim(),
    }),
  );
}

export class WorkerApiClient {
  readonly baseUrl: string;
  readonly token: string;

  constructor(workerUrl: string, apiToken: string) {
    this.baseUrl = normalizeWorkerUrl(workerUrl);
    this.token = apiToken.trim();
  }

  private headers(extra?: Record<string, string>): Record<string, string> {
    return {
      Authorization: `Bearer ${this.token}`,
      ...extra,
    };
  }

  buildFileUrl(kind: "uploads" | "outputs", filePath: string): string {
    const encoded = encodeURIComponent(this.token);
    return `${this.baseUrl}/api/files/${kind}/${filePath}?token=${encoded}`;
  }

  async health(): Promise<HealthResponse> {
    const resp = await fetch(`${this.baseUrl}/api/health`, {
      headers: this.headers(),
      cache: "no-store",
    });
    if (!resp.ok) {
      throw new Error(
        resp.status === 401
          ? "API Token hatalı veya eksik."
          : `Sunucu yanıt hatası (${resp.status}).`,
      );
    }
    return (await resp.json()) as HealthResponse;
  }

  async uploadFile(
    file: File,
    kind: "image" | "voice" | "music",
  ): Promise<UploadResponse> {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("kind", kind);

    const resp = await fetch(`${this.baseUrl}/api/upload`, {
      method: "POST",
      headers: this.headers(),
      body: formData,
    });
    if (!resp.ok) {
      const text = await resp.text();
      throw new Error(`Yükleme başarısız: ${text || resp.status}`);
    }
    return (await resp.json()) as UploadResponse;
  }

  async createJob(payload: RenderJobPayload): Promise<JobStatus> {
    const resp = await fetch(`${this.baseUrl}/api/jobs`, {
      method: "POST",
      headers: this.headers({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload),
    });
    if (!resp.ok) {
      const data = await resp.json().catch(() => null);
      throw new Error(data?.detail || `Üretim başlatılamadı (${resp.status}).`);
    }
    return (await resp.json()) as JobStatus;
  }

  async listJobs(): Promise<JobStatus[]> {
    const resp = await fetch(`${this.baseUrl}/api/jobs`, {
      headers: this.headers(),
      cache: "no-store",
    });
    if (!resp.ok) {
      throw new Error(`Projeler alınamadı (${resp.status}).`);
    }
    return (await resp.json()) as JobStatus[];
  }

  async getJob(jobId: string): Promise<JobStatus> {
    const resp = await fetch(`${this.baseUrl}/api/jobs/${jobId}`, {
      headers: this.headers(),
      cache: "no-store",
    });
    if (!resp.ok) {
      throw new Error(`İş durumu alınamadı (${resp.status}).`);
    }
    return (await resp.json()) as JobStatus;
  }

  async cancelJob(jobId: string): Promise<JobStatus> {
    const resp = await fetch(`${this.baseUrl}/api/jobs/${jobId}/cancel`, {
      method: "POST",
      headers: this.headers(),
    });
    if (!resp.ok) {
      throw new Error(`İptal işlemi başarısız (${resp.status}).`);
    }
    return (await resp.json()) as JobStatus;
  }

  subscribeToJob(
    jobId: string,
    onUpdate: (status: JobStatus) => void,
    onDone?: (status: JobStatus) => void,
  ): () => void {
    let closed = false;
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let ws: WebSocket | null = null;

    const finishIfTerminal = (st: JobStatus) => {
      if (["completed", "failed", "cancelled"].includes(st.status)) {
        if (pollTimer) {
          clearInterval(pollTimer);
          pollTimer = null;
        }
        if (onDone) onDone(st);
      }
    };

    const startPolling = () => {
      if (closed || pollTimer) return;
      pollTimer = setInterval(async () => {
        if (closed) return;
        try {
          const st = await this.getJob(jobId);
          onUpdate(st);
          finishIfTerminal(st);
        } catch {
          // Retry next tick
        }
      }, 2500);
    };

    try {
      const wsBase = this.baseUrl
        .replace(/^https:\/\//i, "wss://")
        .replace(/^http:\/\//i, "ws://");
      const url = `${wsBase}/ws/jobs/${jobId}?token=${encodeURIComponent(this.token)}`;
      ws = new WebSocket(url);

      ws.onmessage = (event) => {
        if (closed) return;
        try {
          const st = JSON.parse(event.data) as JobStatus;
          onUpdate(st);
          finishIfTerminal(st);
        } catch {
          // Ignore malformed payload
        }
      };

      ws.onerror = () => {
        startPolling();
      };

      ws.onclose = () => {
        if (!closed) {
          startPolling();
        }
      };
    } catch {
      startPolling();
    }

    return () => {
      closed = true;
      if (pollTimer) clearInterval(pollTimer);
      if (ws && ws.readyState < WebSocket.CLOSING) {
        ws.close();
      }
    };
  }
}
