"use client";

import { useState } from "react";
import { isAxiosError } from "axios";
import { AlertCircle, Check, ListChecks, Loader2, Sparkles } from "lucide-react";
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
import type { CodeSeoCheck, CodeSeoProposal } from "../types";

export function CodeSeoDialog({ projectId }: { projectId: number }) {
  const isGenerating = useCodeWorkspace((state) => state.isGenerating);
  const saveState = useCodeWorkspace((state) => state.saveState);
  const hasIndex = useCodeWorkspace((state) => Boolean(state.files["index.html"]));
  const [open, setOpen] = useState(false);
  const [operation, setOperation] = useState<"check" | "draft" | "apply" | null>(null);
  const [checks, setChecks] = useState<CodeSeoCheck[]>([]);
  const [proposal, setProposal] = useState<CodeSeoProposal | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const busy = isGenerating || saveState === "saving";
  const canDraft = hasIndex && checks.some((check) => check.issue);

  async function runChecks() {
    if (busy || operation) return;
    setOperation("check");
    setProposal(null);
    setError("");
    setNotice("");
    setChecks([]);
    try {
      setChecks(await codeWorkspaceApi.getSeoChecks(projectId));
    } catch {
      setError("Could not check SEO. Try again.");
    } finally {
      setOperation(null);
    }
  }

  async function draftFixes() {
    if (busy || operation || saveState === "error") return;
    setOperation("draft");
    setError("");
    setNotice("");
    try {
      const draft = await codeWorkspaceApi.proposeSeo(projectId);
      if (draft.changes.length) {
        setProposal(draft);
        setSelected(draft.changes.map(({ id }) => id));
      } else {
        setChecks(await codeWorkspaceApi.getSeoChecks(projectId));
      }
    } catch (failure) {
      setError(apiError(failure, "Could not draft SEO fixes. Try again."));
    } finally {
      setOperation(null);
    }
  }

  async function applyFixes() {
    if (!proposal || !selected.length || busy || operation || saveState === "error") return;
    setOperation("apply");
    setError("");
    const previous = codeWorkspace.getContent("index.html");
    try {
      const changes = proposal.changes.filter(({ id }) => selected.includes(id)).map(({ id, after }) => ({ id, after }));
      const result = await codeWorkspaceApi.applySeo(projectId, proposal.revision, changes);
      codeWorkspace.acceptSeoChanges(projectId, previous, result.content, result.version);
      setProposal(null);
      setChecks(result.checks);
      setNotice("Selected fixes saved. The checklist has been rerun.");
    } catch (failure) {
      if (isAxiosError(failure) && failure.response?.status === 409) {
        setProposal(null);
        setChecks([]);
      }
      setError(apiError(failure, "Could not apply SEO fixes. Try again."));
    } finally {
      setOperation(null);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && operation === "apply") return;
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
          <DialogTitle>{proposal ? "Review SEO fixes" : "Check SEO"}</DialogTitle>
          <DialogDescription>
            {proposal ? "Choose the changes to save in " : "Checks metadata in the saved "}<code>index.html</code>.
          </DialogDescription>
        </DialogHeader>
        <div aria-live="polite" aria-busy={Boolean(operation)}>
          {operation && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              {operation === "check" ? "Checking saved HTML" : operation === "draft" ? "Drafting SEO fixes" : "Saving and checking fixes"}
            </p>
          )}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          {notice && <p className="mb-2 text-sm text-muted-foreground">{notice}</p>}
          {proposal && (
            <ul className="divide-y rounded-md border">
              {proposal.changes.map(({ id, label, before, after }) => (
                <li key={id} className="px-3 py-2.5">
                  <label className="flex cursor-pointer items-start gap-2 text-sm font-medium">
                    <input
                      type="checkbox"
                      className="mt-0.5 accent-primary"
                      checked={selected.includes(id)}
                      disabled={Boolean(operation)}
                      onChange={(event) => {
                        const checked = event.currentTarget.checked;
                        setSelected((current) => checked ? [...current, id] : current.filter((value) => value !== id));
                      }}
                    />
                    {label}
                  </label>
                  <dl className="ml-5 mt-1 space-y-1 break-words text-sm">
                    <div className="text-muted-foreground"><dt className="inline font-medium">Before</dt> · <dd className="inline">{before || "Missing"}</dd></div>
                    <div><dt className="inline font-medium">After</dt> · <dd className="inline">{after}</dd></div>
                  </dl>
                </li>
              ))}
            </ul>
          )}
          {!proposal && checks.length > 0 && (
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
        {proposal ? (
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setProposal(null);
                setError("");
              }}
              disabled={Boolean(operation)}
            >
              Back to checklist
            </Button>
            <Button onClick={() => void applyFixes()} disabled={busy || Boolean(operation) || !selected.length || saveState === "error"}>Apply selected fixes</Button>
          </DialogFooter>
        ) : (
          <DialogFooter className="flex-wrap">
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
            <Button variant={canDraft ? "outline" : "default"} onClick={() => void runChecks()} disabled={busy || Boolean(operation)}>Run again</Button>
            {canDraft && (
              <Button onClick={() => void draftFixes()} disabled={busy || Boolean(operation) || saveState === "error"}>
                <Sparkles className="h-4 w-4" aria-hidden="true" /> Fix with AI
              </Button>
            )}
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}

function apiError(error: unknown, fallback: string) {
  const message = isAxiosError(error) ? error.response?.data?.message : undefined;
  return typeof message === "string" ? message : fallback;
}
