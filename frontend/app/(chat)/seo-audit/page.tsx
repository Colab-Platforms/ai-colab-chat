"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { isAxiosError } from "axios";
import { CircleAlert, CircleCheck, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StudioHero } from "@/components/studio/studio-parts";
import { useAuth } from "@/context/auth-context";
import api from "@/lib/api";
import { SeoAgent } from "./seo-agent";
import { SeoGithubPr } from "./seo-github-pr";

interface Finding {
  id: string;
  label: string;
  status: "pass" | "issue";
  evidence: string | null;
  issue: string | null;
}

interface PageReport {
  requestedUrl: string;
  finalUrl: string;
  statusCode: number;
  findings: Finding[];
  redirects?: { from: string; to: string; status: number }[];
}

interface PageInventory {
  titleLength: number | null;
  descriptionLength: number | null;
  h1Count: number;
  headings: string[];
  approximateWords: number;
  imageCount: number;
  missingAltCount: number;
  structuredData: string[];
  invalidJsonLd: number;
}

interface UrlCheck {
  url: string;
  finalUrl?: string;
  status: number | null;
  redirects: NonNullable<PageReport["redirects"]>;
  reason?: string;
}

interface TechnicalReport {
  linksChecked: number;
  linksDiscovered: number;
  brokenLinks: { from: string[]; url: string; status: number }[];
  sitemapWithoutObservedLink: string[];
  redirectChecks: (UrlCheck & { label: string })[];
  missingPage: UrlCheck;
  findings: Finding[];
}

type Analysis = {
  overview: string | null;
  recommendations: { findingId: string; reason: string; action: string }[];
  answer?: string;
};

type RenderedAudit =
  | {
      status: "complete";
      findings: Finding[];
      url: string;
      initialHeading: string;
      renderedHeading: string;
      initialLinks: number;
      renderedLinks: number;
      limited: boolean;
    }
  | { status: "unavailable"; reason: string };

interface SiteReport {
  mode: "site" | "expanded";
  finalUrl: string;
  pages: (PageReport & { source: "submitted" | "sitemap" | "link"; inventory?: PageInventory; rendered?: RenderedAudit; renderedInventory?: PageInventory })[];
  skipped: { url: string; reason: string; status?: number }[];
  discovery: { sitemapsRead: number; sitemapPages: number; linkedPages: number };
  limit: "pages" | "time" | null;
  maxPages: number;
  technical?: TechnicalReport;
  ai: Analysis | null;
}

type Report =
  | (PageReport & { mode: "page"; ai: Analysis | null })
  | (PageReport & { mode: "rendered"; rendered: RenderedAudit; ai: Analysis | null })
  | SiteReport;

export default function SeoAuditPage() {
  const { user, isLoading } = useAuth();
  const [view, setView] = useState<"agent" | "reports">("agent");
  const navigation = (
    <div role="group" aria-label="SEO workspace" className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-border bg-surface p-1">
      <Button type="button" size="sm" variant={view === "agent" ? "secondary" : "ghost"} aria-pressed={view === "agent"} onClick={() => setView("agent")}>Ask SEO Agent</Button>
      <Button type="button" size="sm" variant={view === "reports" ? "secondary" : "ghost"} aria-pressed={view === "reports"} onClick={() => setView("reports")}>Audit tools</Button>
    </div>
  );

  return (
    <div className="relative h-full overflow-y-auto">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[34rem] bg-[radial-gradient(ellipse_at_top,var(--cl-accent-soft),transparent_70%)] opacity-70" />
      <div className="relative mx-auto w-full max-w-[52rem] px-4 pb-16 sm:px-5">
        {isLoading || !user ? (
          <div className="space-y-6 pt-[12vh] text-center">
            <StudioHero title="SEO Agent" subtitle="Ask about a website and get SEO fixes grounded in its published pages." />
            {isLoading ? (
              <p role="status" className="text-sm text-muted-foreground">Loading account…</p>
            ) : <Button asChild><Link href="/login">Sign in to run an audit</Link></Button>}
          </div>
        ) : (
          <>
            <div hidden={view !== "agent"}>
              <SeoAgent<Report> key={user.id}
                renderReport={(report) => "pages" in report ? <SiteResults report={report} evidenceOnly /> : <AuditReport report={report} />}
                renderSummary={(report) => "pages" in report ? <SiteSummary report={report} /> : null}
                renderFix={(id, report) => "pages" in report ? <SeoGithubPr key={`github-pr-${id}`} auditId={id} pages={report.pages} /> : null}
                navigation={view === "agent" ? navigation : null} />
            </div>
            <div hidden={view !== "reports"}>
              <section className="space-y-6 pt-8 sm:pt-12">
                <StudioHero title="SEO audit tools" subtitle="Choose a published page and the checks you want to run." />
                <div className="flex justify-center">{view === "reports" && navigation}</div>
                <AuditTools key={user.id} />
              </section>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function renderAuditReport(report: Report) {
  return "pages" in report ? <SiteResults report={report} /> : <AuditReport report={report} />;
}

function AuditTools() {
  const [url, setUrl] = useState("");
  const [mode, setMode] = useState<Report["mode"]>("page");
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState("");

  async function runAudit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !url.trim()) return;
    setBusy(true);
    setError("");
    setReport(null);
    try {
      const timeout = { page: 26_000, site: 40_000, rendered: 40_000, expanded: 75_000 };
      const result = await api.post<{ data: Report }>("/seo-audits", { url: url.trim(), mode }, { timeout: timeout[mode] });
      setReport(result.data.data);
    } catch (failure) {
      const message = isAxiosError(failure) ? failure.response?.data?.message : undefined;
      setError(typeof message === "string" ? message : "Could not reach the audit service. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
        <form onSubmit={runAudit} className="rounded-xl border bg-card p-4 sm:p-5">
          <fieldset disabled={busy} className="mb-4">
            <legend className="text-sm font-medium">Audit scope</legend>
            <div className="mt-2 flex flex-wrap gap-4 text-sm">
              <label className="flex items-center gap-2">
                <input type="radio" name="scope" checked={mode === "page"} onChange={() => setMode("page")} />
                Single page
              </label>
              <label className="flex items-center gap-2">
                <input type="radio" name="scope" checked={mode === "site"} onChange={() => setMode("site")} />
                Site sample (up to 5 pages)
              </label>
              <label className="flex items-center gap-2">
                <input type="radio" name="scope" checked={mode === "rendered"} onChange={() => setMode("rendered")} />
                Rendered page (JavaScript)
              </label>
              <label className="flex items-center gap-2">
                <input type="radio" name="scope" checked={mode === "expanded"} onChange={() => setMode("expanded")} />
                Expanded site audit (up to 15 pages)
              </label>
            </div>
            {mode === "rendered" && <p className="mt-2 text-xs text-muted-foreground">Compares the returned HTML with a browser snapshot using scripts and data from the page&apos;s origin.</p>}
            {mode === "expanded" && <p className="mt-2 text-xs text-muted-foreground">Includes page inventory, technical checks, and browser snapshots for selected pages.</p>}
          </fieldset>
          <label htmlFor="seo-audit-url" className="text-sm font-medium">Published page URL</label>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row">
            <Input
              id="seo-audit-url"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              type="url"
              placeholder="https://example.com"
              required
              maxLength={2048}
              disabled={busy}
              className="h-10"
            />
            <Button type="submit" disabled={busy || !url.trim()} className="h-10 shrink-0">
              {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              {busy ? "Auditing…" : "Run audit"}
            </Button>
          </div>
        </form>
        {error && <p role="alert" className="rounded-lg border border-destructive/30 px-4 py-3 text-sm text-destructive">{error}</p>}
        <div aria-live="polite" aria-busy={busy}>
          {report && renderAuditReport(report)}
        </div>
    </div>
  );
}

function AuditReport({ report }: { report: PageReport & { ai: Analysis | null; rendered?: RenderedAudit } }) {
  const issueCount = report.findings.filter(({ status }) => status === "issue").length;
  const rendered = report.rendered;
  const evidence = [
    ...report.findings,
    ...(rendered?.status === "complete" ? rendered.findings.map((finding) => ({
      ...finding,
      id: `rendered:${finding.id}`,
      label: `${finding.label} after JavaScript`,
    })) : []),
  ];
  return (
    <section aria-labelledby="seo-audit-report" className="overflow-hidden rounded-xl border bg-card">
      <div className="border-b px-4 py-4 sm:px-5">
        <h2 id="seo-audit-report" className="text-base font-semibold">Audit results</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          HTTP {report.statusCode} · {issueCount} {issueCount === 1 ? "issue" : "issues"} across {report.findings.length} initial checks
        </p>
        <p className="mt-1 break-all text-sm text-muted-foreground">
          {report.finalUrl !== report.requestedUrl && "Redirected to "}{report.finalUrl}
        </p>
      </div>
      {rendered && <RenderComparison report={report} rendered={rendered} />}
      <Recommendations ai={report.ai} findings={evidence} />
      <h3 className="px-4 pt-4 text-sm font-semibold sm:px-5">{rendered ? "Initial HTML checks" : "Verified checks"}</h3>
      <VerifiedChecks findings={report.findings} />
    </section>
  );
}

function RenderComparison({ report, rendered }: { report: PageReport; rendered: RenderedAudit }) {
  if (rendered.status === "unavailable") {
    return <p role="status" className="border-b px-4 py-4 text-sm text-muted-foreground sm:px-5">{rendered.reason}</p>;
  }
  const changes = rendered.findings.flatMap((after) => {
    const before = report.findings.find(({ id }) => id === after.id);
    return before && (before.evidence !== after.evidence || before.status !== after.status) ? [{ before, after }] : [];
  });
  return (
    <div className="border-b px-4 py-4 sm:px-5">
      <h3 className="text-sm font-semibold">Before and after JavaScript</h3>
      {rendered.url !== report.finalUrl && <p className="mt-1 break-all text-sm text-muted-foreground">Browser location {rendered.url}</p>}
      {rendered.limited && (
        <p className="mt-1 text-sm text-muted-foreground">Some page resources were blocked or unavailable. The rendered snapshot may be incomplete.</p>
      )}
      <dl className="mt-3 space-y-3 text-sm">
        <div><dt className="font-medium">Same-origin links</dt><dd className="text-muted-foreground">{rendered.initialLinks} in initial HTML · {rendered.renderedLinks} after JavaScript</dd></div>
        {rendered.initialHeading !== rendered.renderedHeading && (
          <div>
            <dt className="font-medium">Main heading</dt>
            <dd className="break-words text-muted-foreground">Initial HTML · {rendered.initialHeading || "Missing"}</dd>
            <dd className="break-words text-muted-foreground">After JavaScript · {rendered.renderedHeading || "Missing"}</dd>
          </div>
        )}
        {changes.map(({ before, after }) => (
          <div key={after.id}>
            <dt className="font-medium">{after.label}</dt>
            <dd className="break-words text-muted-foreground">Initial HTML · {before.evidence ?? "Missing"}</dd>
            <dd className="break-words text-muted-foreground">After JavaScript · {after.evidence ?? "Missing"}</dd>
          </div>
        ))}
      </dl>
      {!changes.length && <p className="mt-3 text-sm text-muted-foreground">The checked metadata matched in both snapshots.</p>}
      <details className="mt-3 border-t pt-2">
        <summary className="cursor-pointer text-sm font-medium">All rendered checks</summary>
        <VerifiedChecks findings={rendered.findings} />
      </details>
    </div>
  );
}

function siteFindings(report: SiteReport) {
  return [
    ...(report.technical?.findings ?? []).map((finding) => ({ ...finding, url: report.finalUrl })),
    ...report.pages.flatMap((page, index) => page.findings.map((finding) => ({
      ...finding,
      id: `${index + 1}:${finding.id}`,
      url: page.finalUrl,
    }))),
  ];
}

function SiteSummary({ report }: { report: SiteReport }) {
  const findings = siteFindings(report).filter(({ status }) => status === "issue");
  const recommendations = (report.ai?.recommendations ?? []).flatMap(({ findingId, action }) => {
    const finding = findings.find(({ id }) => id === findingId);
    return finding ? [{ ...finding, action }] : [];
  });
  const fixes = recommendations.length ? recommendations : findings.slice(0, 5).map((finding) => ({ ...finding, action: finding.issue }));
  const checked = report.pages.length;
  return (
    <div className="space-y-4 text-sm">
      <p className="text-muted-foreground">
        {checked} {checked === 1 ? "page" : "pages"} checked
        {report.skipped.length > 0 && ` · ${report.skipped.length} skipped`}
        {report.technical && ` · ${report.technical.linksChecked} internal link targets verified`}
      </p>
      {fixes.length ? (
        <section>
          <h3 className="font-semibold">{recommendations.length ? "What to fix first" : "Issues to review"}</h3>
          <ol className="mt-2 list-decimal space-y-3 pl-5">
            {fixes.map(({ id, label, url, evidence, action }) => (
              <li key={id} className="space-y-0.5 break-words pl-1">
                <h4 className="font-medium">{label}</h4>
                <p className="break-all text-xs text-muted-foreground">{url}</p>
                {evidence && <p className="text-muted-foreground">{evidence}</p>}
                {action && <p>{action}</p>}
              </li>
            ))}
          </ol>
        </section>
      ) : <p>No issues found in the checks that completed.</p>}
      <section className="space-y-1">
        <h3 className="font-semibold">Audit limits</h3>
        {report.limit && <p className="text-muted-foreground">
          {report.limit === "time" ? "The audit reached its time limit." : "The audit reached its page limit."}
        </p>}
        <p className="text-muted-foreground">This is a sample of the site. Google indexing, Search Console data, and real-user performance were outside this audit.</p>
      </section>
    </div>
  );
}

function SiteResults({ report, evidenceOnly = false }: { report: SiteReport; evidenceOnly?: boolean }) {
  return (
    <section aria-labelledby="seo-site-results" className="overflow-hidden rounded-xl border bg-card">
      <div className="border-b px-4 py-4 sm:px-5">
        <h2 id="seo-site-results" className="text-base font-semibold">{report.mode === "expanded" ? "Expanded site audit" : "Site sample results"}</h2>
        <p className="mt-1 break-all text-sm text-muted-foreground">{report.finalUrl}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {report.pages.length} {report.pages.length === 1 ? "page" : "pages"} checked · Up to {report.maxPages} per audit
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          {report.discovery.sitemapsRead
            ? `${report.discovery.sitemapPages} URLs discovered from ${report.discovery.sitemapsRead} sitemap file(s)`
            : "No usable sitemap read"} · {report.discovery.linkedPages} more from page links
        </p>
        {report.limit && <p className="mt-1 text-sm text-muted-foreground">
          {report.limit === "time" ? "The time limit was reached. These are partial results." : "The page limit was reached. Some discovered URLs were not checked."}
        </p>}
      </div>
      {!evidenceOnly && <Recommendations ai={report.ai} findings={siteFindings(report)} site />}
      {report.technical && <TechnicalResults report={report.technical} />}
      <h3 className="px-4 py-3 text-sm font-semibold sm:px-5">Verified checks by page</h3>
      {report.pages.map((page) => (
        <details key={page.finalUrl} className="border-t">
          <summary className="cursor-pointer break-all px-4 py-3 text-sm font-medium sm:px-5">
            {page.finalUrl}
            <span className="ml-2 text-xs font-normal text-muted-foreground">
              HTTP {page.statusCode} · {page.source === "submitted" ? "Starting URL" : page.source === "sitemap" ? "Sitemap" : "Page link"} · {page.findings.filter(({ status }) => status === "issue").length} to review
            </span>
          </summary>
          {page.redirects && page.redirects.length > 0 && <RedirectHops redirects={page.redirects} />}
          {page.inventory && <Inventory inventory={page.inventory} />}
          {page.rendered && <RenderComparison report={page} rendered={page.rendered} />}
          {page.renderedInventory && <details className="border-b px-4 py-3 sm:px-5">
            <summary className="cursor-pointer text-sm font-medium">Rendered page inventory</summary>
            <Inventory inventory={page.renderedInventory} />
          </details>}
          <VerifiedChecks findings={page.findings} />
        </details>
      ))}
      {report.skipped.length > 0 && (
        <div className="border-t px-4 py-4 sm:px-5">
          <h3 className="text-sm font-semibold">Pages skipped</h3>
          <ul className="mt-2 space-y-2 text-sm text-muted-foreground">
            {report.skipped.map(({ url, reason }) => <li key={url} className="break-all">{url} · {reason}</li>)}
          </ul>
        </div>
      )}
    </section>
  );
}

function Inventory({ inventory }: { inventory: PageInventory }) {
  return (
    <dl className="grid grid-cols-2 gap-3 border-t px-4 py-3 text-sm sm:grid-cols-3 sm:px-5">
      <div><dt className="font-medium">Title length</dt><dd>{inventory.titleLength ?? "Missing"}</dd></div>
      <div><dt className="font-medium">Description length</dt><dd>{inventory.descriptionLength ?? "Missing"}</dd></div>
      <div><dt className="font-medium">Approximate words</dt><dd>{inventory.approximateWords}</dd></div>
      <div><dt className="font-medium">Images missing alt</dt><dd>{inventory.missingAltCount} of {inventory.imageCount}</dd></div>
      <div className="break-words"><dt className="font-medium">H1 headings ({inventory.h1Count})</dt><dd>{inventory.headings.filter(Boolean).join(" · ") || "Missing"}</dd></div>
      <div><dt className="font-medium">Structured data</dt><dd>{inventory.structuredData.join(", ") || "None found"}{inventory.invalidJsonLd > 0 && ` · ${inventory.invalidJsonLd} invalid JSON-LD`}</dd></div>
    </dl>
  );
}

function RedirectHops({ redirects }: { redirects: UrlCheck["redirects"] }) {
  return (
    <ul className="space-y-1 px-4 py-2 text-sm text-muted-foreground">
      {redirects.map((hop) => (
        <li key={hop.from} className="break-all">HTTP {hop.status} · {hop.from} → {hop.to}</li>
      ))}
    </ul>
  );
}

function TechnicalResults({ report }: { report: TechnicalReport }) {
  return (
    <div className="space-y-3 border-b px-4 py-4 text-sm sm:px-5">
      <h3 className="font-semibold">Technical checks</h3>
      <p className="text-muted-foreground">{report.linksChecked} of {report.linksDiscovered} discovered internal targets verified</p>
      {report.brokenLinks.length > 0 && (
        <div>
          <h4 className="font-medium">Broken internal link targets</h4>
          <ul className="mt-1 space-y-2 text-muted-foreground">
            {report.brokenLinks.map(({ url, from, status }) => (
              <li key={url} className="break-all">
                HTTP {status} · {url}
                <p className="mt-0.5 text-xs">Linked from {from.join(", ")}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
      {report.sitemapWithoutObservedLink.length > 0 && (
        <details>
          <summary className="cursor-pointer font-medium">Sitemap URLs without an observed link ({report.sitemapWithoutObservedLink.length})</summary>
          <p className="mt-1 text-muted-foreground">This check uses links from the HTML of the pages audited.</p>
          <ul className="mt-1 space-y-1 text-muted-foreground">
            {report.sitemapWithoutObservedLink.map((url) => <li key={url} className="break-all">{url}</li>)}
          </ul>
        </details>
      )}
      <details>
        <summary className="cursor-pointer font-medium">Redirects and missing-page response</summary>
        <ul className="mt-2 space-y-2">
          {[...report.redirectChecks, { ...report.missingPage, label: "Generated missing URL" }].map((check) => (
            <li key={check.label} className="break-all">
              <p>{check.label} · {check.status === null ? "Unverified" : `HTTP ${check.status}`}</p>
              <p className="text-muted-foreground">{check.reason || check.url}</p>
              {check.redirects.length > 0 && <RedirectHops redirects={check.redirects} />}
            </li>
          ))}
        </ul>
      </details>
      {report.findings.map(({ id, issue }) => <p className="text-muted-foreground" key={id}>{issue}</p>)}
    </div>
  );
}

function Recommendations({ ai, findings, site = false }: {
  ai: Analysis | null;
  findings: (Finding & { url?: string })[];
  site?: boolean;
}) {
  const recommendations = ai?.recommendations ?? [];
  return (
    <>
      {ai?.overview && (
        <div className="border-b px-4 py-4 sm:px-5">
          <h3 className="text-sm font-semibold">{site ? "Sample overview" : "Page overview"}</h3>
          <p className="mt-1 break-words text-sm text-muted-foreground">{ai.overview}</p>
        </div>
      )}
      {recommendations.length > 0 && (
        <div className="border-b px-4 py-4 sm:px-5">
          <h3 className="text-sm font-semibold">AI recommendations</h3>
          <ol className="mt-3 list-decimal space-y-4 pl-5 text-sm marker:font-medium">
            {recommendations.map(({ findingId, reason, action }) => {
              const finding = findings.find(({ id }) => id === findingId);
              return (
                <li key={findingId} className="break-words pl-1">
                  <h4 className="font-medium">{finding?.label}</h4>
                  {finding?.url && <p className="mt-1 break-all text-xs text-muted-foreground">{finding.url}</p>}
                  <p className="mt-1 text-muted-foreground">{finding?.evidence ?? "No value found in the page HTML."}</p>
                  <p className="mt-1 text-muted-foreground">{reason}</p>
                  <p className="mt-1">{action}</p>
                </li>
              );
            })}
          </ol>
        </div>
      )}
      {findings.some(({ status }) => status === "issue") && !recommendations.length && (
        <p role="status" className="border-b px-4 py-3 text-sm text-muted-foreground sm:px-5">
          AI recommendations are unavailable right now. The verified findings below include suggested fixes.
        </p>
      )}
    </>
  );
}

function VerifiedChecks({ findings }: { findings: Finding[] }) {
  return (
      <ul className="divide-y">
        {findings.map((finding) => (
          <li key={finding.id} className="flex items-start gap-3 px-4 py-3 sm:px-5">
            {finding.status === "issue" ? (
              <CircleAlert className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            ) : (
              <CircleCheck className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            )}
            <div className="min-w-0">
              <h4 className="text-sm font-medium">
                {finding.label} <span className="ml-1 text-xs font-normal text-muted-foreground">{finding.status === "pass" ? "Pass" : "Review"}</span>
              </h4>
              {finding.evidence && <p className="mt-1 break-words text-sm text-muted-foreground">{finding.evidence}</p>}
              {finding.issue && <p className="mt-1 break-words text-sm">{finding.issue}</p>}
            </div>
          </li>
        ))}
      </ul>
  );
}
