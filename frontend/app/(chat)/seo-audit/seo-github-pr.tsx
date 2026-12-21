"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { GitPullRequest } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { githubApi } from "@/features/code-workspace/github/api";
import { subscribePopupResult } from "@/features/code-workspace/github/popupChannel";
import { readGithubError, type GithubRepoDto, type GithubStatusDto } from "@/features/code-workspace/github/types";
import api from "@/lib/api";

const supported = new Set(["title", "description", "og-title", "og-description"]);
interface Page { finalUrl: string; findings: { id: string; label: string; status: string }[] }
interface Preview { path: string; repo: string; branch: string; page: string; line: number; removed: string | null; added: string; approval: string }
interface Published { url: string; number: number; repo: string }
const selectStyle = "h-9 w-full rounded-md border border-input bg-background px-2 text-sm";

export function SeoGithubPr({ auditId, pages }: { auditId: number; pages: Page[] }) {
  const endpoint = `/seo-audits/history/${auditId}/github-pr`;
  const options = pages.flatMap((page, pageIndex) => page.findings
    .filter(({ id, status }) => status === "issue" && supported.has(id))
    .map(({ id, label }) => ({ id, label, page: page.finalUrl, pageIndex })));
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<GithubStatusDto | null>(null);
  const [repos, setRepos] = useState<GithubRepoDto[]>([]);
  const [repo, setRepo] = useState("");
  const [branch, setBranch] = useState("");
  const [issueIndex, setIssueIndex] = useState(0);
  const [path, setPath] = useState("");
  const [value, setValue] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [published, setPublished] = useState<Published | null>(null);
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  const issue = options[issueIndex];

  const load = useCallback(async () => {
    setPending("Loading GitHub…");
    setError("");
    try {
      const [current, { data }] = await Promise.all([
        githubApi.getStatus(),
        api.get<{ data: Published | null }>(endpoint, { timeout: 12_000 }),
      ]);
      setStatus(current);
      setPublished(data.data);
      if (current.connected && !data.data) setRepos((await githubApi.listRepos("")).repos);
    } catch (failure) {
      setError(readGithubError(failure, "Could not load GitHub.").message);
    } finally {
      setPending("");
    }
  }, [endpoint]);

  useEffect(() => {
    if (!open) return;
    return subscribePopupResult((result) => {
      if (result.type === "github:connected") void load();
      else setError(result.message);
    });
  }, [load, open]);

  async function connect() {
    const popup = window.open("about:blank", "colab-github", "width=720,height=720");
    if (!popup) { setError("Allow popups to connect GitHub."); return; }
    try {
      popup.location.href = await githubApi.getInstallUrl();
    } catch (failure) {
      popup.close();
      setError(readGithubError(failure, "Could not start GitHub connection.").message);
    }
  }

  async function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!issue || pending) return;
    setPending("Preparing preview…");
    setError("");
    try {
      const { data } = await api.post<{ data: Preview }>(`${endpoint}/preview`, {
        repo, branch, path, value, pageIndex: issue.pageIndex, field: issue.id,
      }, { timeout: 75_000 });
      setPreview(data.data);
    } catch (failure) {
      setError(readGithubError(failure, "Could not preview the fix.").message);
    } finally {
      setPending("");
    }
  }

  async function publish() {
    if (!preview || pending) return;
    setPending("Opening draft PR…");
    setError("");
    try {
      const { data } = await api.post<{ data: Published }>(endpoint, { approval: preview.approval }, { timeout: 125_000 });
      setPublished(data.data);
      setPreview(null);
    } catch (failure) {
      setError(readGithubError(failure, "Could not open the draft PR.").message);
    } finally {
      setPending("");
    }
  }

  if (!issue) return null;
  return (
    <Dialog open={open} onOpenChange={(next) => {
      if (pending && !next) return;
      setOpen(next);
      if (next) void load();
    }}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm"><GitPullRequest aria-hidden="true" /> Create GitHub PR</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-auto">
        <DialogHeader>
          <DialogTitle>Fix SEO with GitHub</DialogTitle>
          <DialogDescription>Review one metadata change for a Next.js App Router page before opening a draft PR.</DialogDescription>
        </DialogHeader>
        {pending && <p role="status" className="text-sm text-muted-foreground">{pending}</p>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {published ? (
          <a className="text-sm text-primary underline" href={published.url} target="_blank" rel="noreferrer">Open {published.repo} PR #{published.number}</a>
        ) : status?.connected && preview ? (
          <div className="space-y-3">
            <p className="break-all text-sm">{preview.page}</p>
            <p className="break-all text-sm text-muted-foreground">{preview.repo} · {preview.branch} · {preview.path}:{preview.line}</p>
            <div aria-label="Metadata diff" className="space-y-1 rounded-md border p-3 font-mono text-sm">
              {preview.removed && <p className="whitespace-pre-wrap break-all text-destructive">− {preview.removed}</p>}
              <p className="whitespace-pre-wrap break-all text-foreground">+ {preview.added}</p>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="outline" disabled={Boolean(pending)} onClick={() => { setPreview(null); setError(""); }}>Edit preview</Button>
              <Button type="button" disabled={Boolean(pending)} onClick={() => void publish()}>Open draft PR</Button>
            </div>
          </div>
        ) : status?.connected ? (
          <form onSubmit={prepare} className="space-y-3">
            <label className="block space-y-1 text-sm">Repository
              <select className={selectStyle} value={repo} required onChange={(event) => {
                setRepo(event.target.value);
                setBranch(repos.find(({ fullName }) => fullName === event.target.value)?.defaultBranch ?? "");
              }}>
                <option value="">Select a repository</option>
                {repos.map(({ id, fullName, isPrivate }) => <option key={id} value={fullName}>{fullName}{isPrivate ? " (private)" : ""}</option>)}
              </select>
            </label>
            <label className="block space-y-1 text-sm">Base branch<Input value={branch} onChange={(event) => setBranch(event.target.value)} required maxLength={200} /></label>
            <label className="block space-y-1 text-sm">Audit finding
              <select className={selectStyle} value={issueIndex} onChange={(event) => { setIssueIndex(Number(event.target.value)); setPath(""); setValue(""); }}>
                {options.map((item, index) => <option key={index} value={index}>{item.label} · {new URL(item.page).pathname}</option>)}
              </select>
            </label>
            <label className="block space-y-1 text-sm">Source file
              <Input value={path} placeholder={`app${new URL(issue.page).pathname.replace(/\/$/, "")}/page.tsx`} onChange={(event) => setPath(event.target.value)} required maxLength={500} />
            </label>
            <label className="block space-y-1 text-sm">New metadata value<Input value={value} onChange={(event) => setValue(event.target.value)} required maxLength={300} /></label>
            <div className="flex flex-wrap items-center justify-between gap-2">
              {status.connection && <a className="text-sm text-primary underline" href={status.connection.manageUrl} target="_blank" rel="noreferrer">Manage repository access</a>}
              <Button type="submit" disabled={Boolean(pending)}>Preview change</Button>
            </div>
          </form>
        ) : status?.configured ? (
          <Button type="button" onClick={() => void connect()}>Connect GitHub</Button>
        ) : status && <p className="text-sm text-muted-foreground">GitHub integration is unavailable on this server.</p>}
      </DialogContent>
    </Dialog>
  );
}
