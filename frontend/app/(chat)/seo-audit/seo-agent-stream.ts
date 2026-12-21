import { API_BASE_URL } from "@/lib/api";

export interface SeoAuditProgress {
  step: "fetch" | "robots" | "sitemap" | "pages" | "technical" | "render" | "answer";
  status: "running" | "complete" | "partial" | "skipped";
  detail?: string;
}

export interface AuditSummary {
  id: number;
  url: string;
  createdAt: string;
}

export interface SeoTurn {
  role: "user" | "assistant";
  content: string;
}

export interface SavedAudit<Report> extends AuditSummary {
  report: Report;
  activity: SeoAuditProgress[];
  turns: SeoTurn[];
}

type AuditEvent<Report> =
  | { type: "progress"; progress: SeoAuditProgress }
  | { type: "complete"; conversation: SavedAudit<Report> }
  | { type: "error"; message: string };

export async function streamSeoAudit<Report>(
  input: { url: string; question: string; prompt: string },
  onProgress: (progress: SeoAuditProgress) => void,
  signal: AbortSignal,
): Promise<SavedAudit<Report>> {
  const token = localStorage.getItem("token");
  const response = await fetch(`${API_BASE_URL}/seo-audits/agent`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(input),
    signal,
  });
  if (response.status === 401 && token && localStorage.getItem("token") === token) {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    window.dispatchEvent(new CustomEvent("auth:unauthorized"));
  }
  if (!response.ok || !response.headers.get("content-type")?.includes("text/event-stream") || !response.body) {
    const result = await response.json().catch(() => null);
    throw new Error(result?.message || "Could not start the SEO audit.");
  }

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += value;
      const frames = buffer.split("\n\n");
      buffer = frames.pop() ?? "";
      for (const frame of frames) {
        if (!frame.startsWith("data: ")) continue;
        const event = JSON.parse(frame.slice(6)) as AuditEvent<Report>;
        if (event.type === "complete") return event.conversation;
        if (event.type === "error") throw new Error(event.message);
        if (event.type === "progress") onProgress(event.progress);
      }
    }
    throw new Error("The audit connection closed early. Check SEO history before trying again.");
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
