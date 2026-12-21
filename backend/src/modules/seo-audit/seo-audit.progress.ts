export interface SeoAuditProgress {
  step: "fetch" | "robots" | "sitemap" | "pages" | "technical" | "render" | "answer";
  status: "running" | "complete" | "partial" | "skipped";
  detail?: string;
}

export type ReportSeoProgress = (progress: SeoAuditProgress) => void;
