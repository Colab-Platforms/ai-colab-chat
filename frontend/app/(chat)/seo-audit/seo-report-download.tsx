"use client";

import { useState } from "react";
import { isAxiosError } from "axios";
import { Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import api from "@/lib/api";

type ExportFormat = "pdf" | "docx";

export function SeoReportDownload({ auditId }: { auditId: number }) {
  const [downloading, setDownloading] = useState<ExportFormat | null>(null);
  const [error, setError] = useState("");

  async function download(format: ExportFormat) {
    if (downloading) return;
    setDownloading(format);
    setError("");
    try {
      const { data, headers } = await api.get<Blob>(`/seo-audits/history/${auditId}/export`, {
        params: { format }, responseType: "blob", timeout: 110_000,
      });
      const disposition = headers["content-disposition"];
      const filename = typeof disposition === "string" ? /filename="([^"]+)"/i.exec(disposition)?.[1] : undefined;
      const url = URL.createObjectURL(data);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename || `seo-audit-${auditId}.${format}`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1_000);
    } catch (failure) {
      const body = isAxiosError(failure) ? failure.response?.data : undefined;
      const response = body instanceof Blob ? await body.text().then(JSON.parse).catch(() => null) : null;
      setError(typeof response?.message === "string" ? response.message : "Could not download the report. Try again.");
    } finally {
      setDownloading(null);
    }
  }

  return (
    <div className="space-y-2">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="outline" size="sm" disabled={Boolean(downloading)} aria-busy={Boolean(downloading)}>
            {downloading ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Download className="size-4" aria-hidden="true" />}
            {downloading ? `Preparing ${downloading === "pdf" ? "PDF" : "Word report"}…` : "Download report"}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem onSelect={() => void download("pdf")}>PDF (.pdf)</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => void download("docx")}>Word (.docx)</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
