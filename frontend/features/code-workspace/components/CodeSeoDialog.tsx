"use client";

import { useState } from "react";
import { AlertCircle, Check, ListChecks, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { codeWorkspaceApi } from "../api";
import { codeWorkspace, useCodeWorkspace } from "../store/codeWorkspaceStore";
import type { CodeSeoCheck } from "../types";

export function CodeSeoDialog({ projectId }: { projectId: number }) {
  const isGenerating = useCodeWorkspace((state) => state.isGenerating);
  const saveState = useCodeWorkspace((state) => state.saveState);
  const hasIndex = useCodeWorkspace((state) => Boolean(state.files["index.html"]));
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [checks, setChecks] = useState<CodeSeoCheck[]>([]);
  const [error, setError] = useState(false);

  const busy = isGenerating || saveState === "saving";

  async function runChecks() {
    if (busy || loading) return;
    setLoading(true);
    setError(false);
    setChecks([]);
    try {
      setChecks(await codeWorkspaceApi.getSeoChecks(projectId));
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (nextOpen) void runChecks();
      }}
    >
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="h-8 shrink-0 gap-1.5 px-2 text-xs"
          disabled={busy}
        >
          <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />
          Check SEO
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Check SEO</DialogTitle>
          <DialogDescription>Checks metadata in the saved <code>index.html</code>.</DialogDescription>
        </DialogHeader>
        <div aria-live="polite" aria-busy={loading}>
          {loading && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Checking saved HTML
            </p>
          )}
          {error && <p role="alert" className="text-sm text-destructive">Could not check SEO. Try again.</p>}
          {checks.length > 0 && (
            <ul className="divide-y rounded-md border">
              {checks.map((check) => (
                <li className="flex items-start gap-2.5 px-3 py-2.5" key={check.id}>
                  {check.issue ? (
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                  ) : (
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-medium">
                      {check.label}
                      <span className="ml-2 text-xs font-normal text-muted-foreground">
                        {check.issue ? "Fix needed" : "Pass"}
                      </span>
                    </p>
                    {check.issue && (
                      <p className="mt-0.5 text-sm text-muted-foreground">
                        <code>{check.path}</code> · {check.issue}
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
        {saveState === "error" && (
          <p className="text-sm text-destructive">Some edits could not be saved. Results reflect the last saved file.</p>
        )}
        <DialogFooter>
          {hasIndex && (
            <Button
              variant="outline"
              onClick={() => {
                codeWorkspace.selectFile("index.html");
                setOpen(false);
              }}
            >
              Open index.html
            </Button>
          )}
          <Button onClick={() => void runChecks()} disabled={busy || loading}>Run again</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
