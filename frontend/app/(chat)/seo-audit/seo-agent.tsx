"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { isAxiosError } from "axios";
import { ArrowUp, History, Loader2, SearchCheck } from "lucide-react";
import { AssistantHero } from "@/components/chat/assistant-hero";
import { Button } from "@/components/ui/button";
import api from "@/lib/api";
import { streamSeoAudit, type AuditSummary, type SavedAudit, type SeoAuditProgress, type SeoTurn } from "./seo-agent-stream";
import { SeoReportDownload } from "./seo-report-download";

type HistoryPage = { items: AuditSummary[]; next: number | null };
const defaultQuestion = "Tell me what this website does and what to improve in its SEO.";
const seoAssistant = {
  name: "SEO Agent",
  description: "Paste a public website URL to see what the site does, find SEO issues, and decide what to fix first.",
};
const auditSteps: Record<SeoAuditProgress["step"], string> = {
  robots: "Check robots.txt",
  fetch: "Fetch starting page",
  sitemap: "Look for sitemaps",
  pages: "Check page SEO",
  technical: "Run technical checks",
  render: "Render pages with Chromium",
  answer: "Prepare the answer",
};
const stepStatuses = { running: "In progress", complete: "Done", partial: "Limited", skipped: "Skipped" };

function AuditActivity({ activity, live = false }: { activity: SeoAuditProgress[]; live?: boolean }) {
  return (
    <details open={live} className="rounded-xl border bg-background px-4 py-3">
      <summary className="cursor-pointer text-sm font-medium">Audit activity</summary>
      <ol className="mt-2 space-y-2 text-sm" aria-live={live ? "polite" : undefined}>
        {activity.map(({ step, status, detail }) => (
          <li key={step} className="flex flex-wrap items-baseline justify-between gap-x-3">
            <span className="min-w-0 break-words">{auditSteps[step]}{detail && <span className="text-muted-foreground"> · {detail}</span>}</span>
            <span className="text-xs text-muted-foreground">{stepStatuses[status]}</span>
          </li>
        ))}
      </ol>
    </details>
  );
}

function websiteIn(message: string, allowBareDomain: boolean) {
  const explicit = message.match(/https?:\/\/[^\s<>"']+/i)?.[0];
  const domain = allowBareDomain
    ? message.match(/(?:^|\s)((?:[a-z0-9-]+\.)+[a-z]{2,24}(?:\/[^\s<>"']*)?)(?=$|[\s.,!?;)])/i)?.[1]
    : undefined;
  const raw = (explicit ?? domain)?.replace(/[.,!?;)]+$/, "");
  if (!raw) return null;
  try {
    const url = new URL(explicit ? raw : `https://${raw}`);
    return { url: url.href, question: message.replace(explicit ?? domain!, " ").trim() };
  } catch {
    return null;
  }
}

export function SeoAgent<Report>({ renderReport, renderSummary, renderFix, navigation }: {
  renderReport: (report: Report) => ReactNode;
  renderSummary: (report: Report) => ReactNode;
  renderFix: (auditId: number, report: Report) => ReactNode;
  navigation: ReactNode;
}) {
  const [draft, setDraft] = useState("");
  const [turns, setTurns] = useState<SeoTurn[]>([]);
  const [audit, setAudit] = useState<SavedAudit<Report> | null>(null);
  const [operation, setOperation] = useState<"audit" | "answer" | "open" | null>(null);
  const [activity, setActivity] = useState<SeoAuditProgress[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyBusy, setHistoryBusy] = useState(false);
  const [history, setHistory] = useState<HistoryPage>({ items: [], next: null });
  const [historyError, setHistoryError] = useState("");
  const [error, setError] = useState("");
  const busy = Boolean(operation) || historyBusy;
  const hasConversation = turns.length > 0;

  async function loadHistory(before?: number) {
    setHistoryBusy(true);
    setHistoryError("");
    try {
      const { data } = await api.get<{ data: HistoryPage }>("/seo-audits/history", { params: { before }, timeout: 12_000 });
      setHistory((previous) => ({
        items: before === undefined ? data.data.items : [...previous.items, ...data.data.items],
        next: data.data.next,
      }));
    } catch {
      setHistoryError("Could not load SEO history.");
    } finally {
      setHistoryBusy(false);
    }
  }

  async function openAudit(id: number) {
    setOperation("open");
    setError("");
    try {
      const { data } = await api.get<{ data: SavedAudit<Report> }>(`/seo-audits/history/${id}`, { timeout: 12_000 });
      setAudit(data.data);
      setTurns(data.data.turns);
      setDraft("");
    } catch {
      setError("Could not open this saved audit.");
    } finally {
      setOperation(null);
    }
  }

  async function submit(text: string, website: ReturnType<typeof websiteIn>) {
    if (!text || operation || historyBusy) return;
    if (!website && !audit) {
      setError("Paste a public website URL to start, for example https://example.com.");
      return;
    }

    const userTurn: SeoTurn = { role: "user", content: text };
    const previous = turns;
    const next = website ? [userTurn] : [...turns, userTurn];
    setError("");
    setDraft("");
    setTurns(next);
    setActivity([]);
    setOperation(website ? "audit" : "answer");
    try {
      if (website) {
        const conversation = await streamSeoAudit<Report>({
          url: website.url,
          question: website.question || defaultQuestion,
          prompt: text,
        }, (progress) => setActivity((previous) => {
          const steps = new Map(previous.map((item) => [item.step, item]));
          steps.set(progress.step, progress);
          return [...steps.values()];
        }), AbortSignal.timeout(85_000));
        setAudit(conversation);
        setTurns(conversation.turns);
        const { id, url, createdAt } = conversation;
        setHistory((current) => ({ ...current, items: [{ id, url, createdAt }, ...current.items] }));
      } else {
        const response = await api.post<{ data: { answer: string } }>(`/seo-audits/history/${audit!.id}/follow-up`, {
          question: text,
        }, { timeout: 18_000 });
        setTurns([...next, { role: "assistant", content: response.data.data.answer }]);
      }
    } catch (failure) {
      setTurns(previous);
      setDraft(text);
      const message = isAxiosError(failure) ? failure.response?.data?.message : failure instanceof Error ? failure.message : undefined;
      setError(typeof message === "string" ? message : "Could not reach the SEO Agent. Try again.");
    } finally {
      setOperation(null);
    }
  }

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    void submit(text, websiteIn(text, !audit));
  }

  const historyPanel = (
        <section id="seo-history" hidden={!historyOpen} aria-label="SEO history" className="space-y-2 rounded-2xl border border-border bg-surface p-4">
          {historyBusy && <p role="status" className="text-sm text-muted-foreground">Loading SEO history…</p>}
          {historyError && <p role="alert" className="text-sm text-destructive">{historyError}</p>}
          {!historyBusy && !historyError && !history.items.length && <p className="text-sm text-muted-foreground">Your completed audits will appear here.</p>}
          {history.items.length > 0 && <ul className="space-y-1">
            {history.items.map((item) => (
              <li key={item.id}>
                <button type="button" className="flex w-full flex-wrap justify-between gap-x-3 rounded-md px-2 py-2 text-left text-sm hover:bg-muted disabled:opacity-50" aria-current={audit?.id === item.id ? "true" : undefined} disabled={busy} onClick={() => void openAudit(item.id)}>
                  <span className="min-w-0 break-all">{item.url}</span>
                  <time dateTime={item.createdAt} className="text-xs text-muted-foreground">{new Date(item.createdAt).toLocaleDateString()}</time>
                </button>
              </li>
            ))}
          </ul>}
          {history.next !== null && <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => void loadHistory(history.next!)}>Load older audits</Button>}
        </section>
  );

  return (
    <div className={hasConversation ? "space-y-5 pt-5 sm:pt-8" : "space-y-5 pt-[clamp(3rem,13vh,8rem)]"}>
      {hasConversation ? (
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="flex items-center gap-2 text-lg font-semibold">
            <SearchCheck className="size-5 text-accent-ink" aria-hidden="true" /> SEO Agent
          </h1>
          {navigation}
        </header>
      ) : (
        <div className="mb-8 sm:mb-10"><AssistantHero assistant={seoAssistant} Icon={SearchCheck} /></div>
      )}
      <div role="log" aria-label="SEO conversation" className="space-y-5 empty:hidden">
        {turns.map((turn, index) => turn.role === "user" ? (
          <div key={index} className="ml-auto max-w-[88%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-primary/10 px-4 py-3 text-sm">
            {turn.content}
          </div>
        ) : (
          <article key={index} className="space-y-3">
            <h2 className="text-xs font-medium text-muted-foreground">SEO Agent</h2>
            <p className="whitespace-pre-wrap break-words text-sm leading-6">{turn.content}</p>
            {index === 1 && audit && operation !== "audit" && (
              <>
                {renderSummary(audit.report)}
                <div className="flex flex-wrap items-start gap-2">
                  <SeoReportDownload key={`download-${audit.id}`} auditId={audit.id} />
                  {renderFix(audit.id, audit.report)}
                </div>
                <AuditActivity activity={audit.activity} />
                <details className="rounded-xl border bg-background">
                  <summary className="cursor-pointer px-4 py-3 text-sm font-medium">Audit evidence</summary>
                  <div className="px-2 pb-2">{renderReport(audit.report)}</div>
                </details>
              </>
            )}
          </article>
        ))}
      </div>
      {operation === "audit" && activity.length > 0 && <AuditActivity activity={activity} live />}
      {operation && (operation !== "audit" || activity.length === 0) && (
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          {operation === "audit" ? "Starting the audit…" : operation === "open" ? "Opening saved audit…" : "Reviewing the audit to answer your question…"}
        </p>
      )}
      {error && <p role="alert" className="rounded-lg border border-destructive/30 px-4 py-3 text-sm text-destructive">{error}</p>}
      <form onSubmit={send} className="rounded-[1.25rem] border border-border bg-surface p-3.5 shadow-cl transition-colors focus-within:border-line-strong sm:p-4">
        <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-1 text-xs font-medium text-accent-ink">
          <SearchCheck className="size-3.5" aria-hidden="true" /> SEO Agent
        </div>
        <label htmlFor="seo-agent-prompt" className="sr-only">Ask the SEO Agent</label>
        <textarea
          id="seo-agent-prompt"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={audit ? "Ask a follow-up about this audit…" : "Paste a website URL and ask the SEO Agent…"}
          disabled={busy}
          maxLength={2_400}
          rows={2}
          className="block min-h-14 w-full resize-y bg-transparent px-1 py-1.5 text-[15px] leading-relaxed text-foreground outline-none placeholder:text-muted-foreground"
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }
          }}
        />
        <div className="mt-2 flex items-end justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-1">
            <Button type="button" variant="outline" size="sm" className="rounded-lg" aria-expanded={historyOpen} aria-controls="seo-history" disabled={busy} onClick={() => {
              if (!historyOpen) void loadHistory();
              setHistoryOpen(!historyOpen);
            }}><History className="size-4" aria-hidden="true" /> SEO history</Button>
            {audit && (
              <>
                <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => {
                  const prompt = audit.turns[0].content;
                  void submit(prompt, websiteIn(prompt, true) ?? { url: audit.url, question: defaultQuestion });
                }}>Run again</Button>
                <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => {
                  setTurns([]);
                  setAudit(null);
                  setDraft("");
                  setError("");
                }}>New audit</Button>
              </>
            )}
          </div>
          <Button type="submit" size="icon-lg" className="rounded-full" disabled={busy || !draft.trim()} aria-label="Send message" title="Send message">
            {operation === "audit" || operation === "answer"
              ? <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              : <ArrowUp className="size-4" aria-hidden="true" />}
          </Button>
        </div>
      </form>
      {!hasConversation && <div className="flex justify-center">{navigation}</div>}
      {historyPanel}
    </div>
  );
}
