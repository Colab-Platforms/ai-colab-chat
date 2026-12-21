import { DOCUMENT_FORMAT_META, type DocumentBlock, type DocumentSpec } from "../document/document.types.js";
import type { SeoAiAnalysis } from "./seo-audit.ai.js";
import type { SeoAuditFinding } from "./seo-audit.service.js";
import type { SeoSiteReport } from "./seo-audit.site.js";

export type SeoExportFormat = "pdf" | "docx";
export type SavedSeoReport = SeoSiteReport & { ai: SeoAiAnalysis | null };

// These checks record both passes and issues on each page. Inventory and
// site-wide diagnostics report issues only, so they belong in the fixes list.
const coreChecks = new Set(["title", "description", "og-title", "og-description", "canonical", "noindex"]);
type Priority = "High" | "Medium" | "Low";
const priorityOrder: Record<Priority, number> = { High: 0, Medium: 1, Low: 2 };
const fixes: Record<string, { priority: Priority; title: string; action: string }> = {
  "site:broken-links": { priority: "High", title: "Broken internal links", action: "Update the links or restore their destinations." },
  "site:missing-page": { priority: "High", title: "Possible soft 404", action: "Return HTTP 404 or 410 for missing pages." },
  "noindex": { priority: "High", title: "Pages marked noindex", action: "Remove noindex only from pages that should appear in search." },
  "title": { priority: "High", title: "Missing page titles", action: "Give each page a clear title." },
  "description": { priority: "Medium", title: "Missing meta descriptions", action: "Write a short, unique description for each affected page." },
  "canonical": { priority: "Medium", title: "Canonical URLs need review", action: "Check that each affected page points to its preferred URL." },
  "missing-h1": { priority: "Medium", title: "Missing main headings", action: "Give each affected page a clear main heading." },
  "missing-alt": { priority: "Medium", title: "Images missing alt text", action: "Describe informative images and use empty alt text for decorative images." },
  "rendered-missing-alt": { priority: "Medium", title: "Images missing alt text", action: "Describe informative images and use empty alt text for decorative images." },
  "render-dependent": { priority: "Medium", title: "Content appears after JavaScript", action: "Include key headings and links in the initial HTML." },
  "invalid-jsonld": { priority: "Medium", title: "Invalid structured data", action: "Correct the JSON-LD syntax." },
  "site:sitemap-links": { priority: "Medium", title: "Sitemap pages with no links found", action: "Check whether important pages are linked from relevant navigation." },
  "long-title": { priority: "Low", title: "Long page titles", action: "Move the most useful wording earlier and remove repetition." },
  "long-description": { priority: "Low", title: "Long meta descriptions", action: "Lead with the main offer and trim the rest." },
  "og-title": { priority: "Low", title: "Missing social preview titles", action: "Set a title to show when the page is shared." },
  "og-description": { priority: "Low", title: "Missing social preview descriptions", action: "Add a short summary for shared links." },
};

function shortPath(url: string) {
  const { pathname, search } = new URL(url);
  const path = pathname + search;
  return path.length > 48 ? `${path.slice(0, 47)}…` : path;
}

function buildFixes(report: SavedSeoReport) {
  const groups = new Map<string, { finding: SeoAuditFinding; urls: Set<string>; recommendationIds: string[] }>();
  function add(finding: SeoAuditFinding, recommendationId: string, url?: string) {
    if (finding.status !== "issue") return;
    const groupId = finding.id === "rendered-missing-alt" ? "missing-alt" : finding.id;
    const group = groups.get(groupId) ?? { finding, urls: new Set<string>(), recommendationIds: [] };
    if (url) group.urls.add(url);
    group.recommendationIds.push(recommendationId);
    groups.set(groupId, group);
  }

  for (const finding of report.technical?.findings ?? []) add(finding, finding.id);
  for (const [index, page] of report.pages.entries()) {
    for (const finding of page.findings) add(finding, `${index + 1}:${finding.id}`, page.finalUrl);
  }

  const recommendations = report.ai?.recommendations ?? [];
  const ranked = [...groups.values()].map(({ finding, urls, recommendationIds }) => {
    const fix = Object.hasOwn(fixes, finding.id) ? fixes[finding.id] : undefined;
    const aiRank = recommendations.findIndex(({ findingId }) => recommendationIds.includes(findingId));
    const suggested = recommendations[aiRank]?.action.replace(/\s+/g, " ").trim();
    const action = urls.size === 1 && finding.id !== "noindex" && suggested && suggested.length <= 100
      ? suggested : fix?.action || "See the audit evidence for the suggested fix.";
    return {
      priority: fix?.priority ?? "Medium", title: fix?.title ?? finding.label, urls, action,
      aiRank: aiRank < 0 ? recommendations.length : aiRank,
    };
  }).sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority] || b.urls.size - a.urls.size
    || a.aiRank - b.aiRank);

  return ranked.slice(0, 5).map(({ priority, title, urls, action }) => {
    const [first] = urls;
    const scope = urls.size > 1 ? `${urls.size} pages` : first ? shortPath(first) : "Site check";
    return `**${priority} · ${title}** (${scope}). ${action}`;
  });
}

export function buildSeoReportSpec(report: SavedSeoReport, createdAt: Date): DocumentSpec {
  const blocks: DocumentBlock[] = [];
  const checks = report.pages.flatMap(({ findings }) => findings.filter(({ id }) => coreChecks.has(id)));
  const passed = checks.filter(({ status }) => status === "pass").length;
  const reviewed = checks.length - passed;
  const date = createdAt.toISOString().slice(0, 10);
  const host = new URL(report.finalUrl).hostname;
  const scope = [
    `${report.pages.length} pages checked`,
    `${report.skipped.length} skipped`,
    ...(report.limit ? [report.limit === "time" ? "Time limit reached" : "Page limit reached"] : []),
    ...(report.discovery.sitemapsRead ? [] : ["No usable sitemap"]),
  ];
  blocks.push({ type: "paragraph", text: `${date} (UTC) · ${scope.join(" · ")}\n${host}${shortPath(report.finalUrl)}` });

  if (checks.length) {
    const score = Math.round(100 * passed / checks.length);
    const barWidth = 24;
    const filled = passed && reviewed ? Math.max(1, Math.min(barWidth - 1, Math.round(barWidth * passed / checks.length)))
      : passed ? barWidth : 0;
    blocks.push(
      { type: "heading", level: 2, text: `Colab audit score · ${score}/100` },
      { type: "code", code: "█".repeat(filled) + "░".repeat(barWidth - filled) },
      { type: "paragraph", text: `${passed} of ${checks.length} core checks passed · Needs review: ${reviewed}\nCore checks cover titles, descriptions, social previews, canonicals, and indexing directives on sampled pages.` },
    );
  } else {
    blocks.push({ type: "paragraph", text: "Score unavailable. No core checks completed." });
  }

  const issues = buildFixes(report);
  blocks.push(
    { type: "heading", level: 2, text: "What to fix first" },
    issues.length ? { type: "list", items: issues } : { type: "paragraph", text: "No verified issues to summarize." },
    { type: "paragraph", text: "Open Audit evidence in Colab for the detailed findings and page list." },
  );

  return { title: "SEO Audit Report", subtitle: host, showPageNumbers: false, blocks };
}

export async function renderSeoReport(report: SavedSeoReport, createdAt: Date, format: SeoExportFormat) {
  const spec = buildSeoReportSpec(report, createdAt);
  const renderer = format === "pdf"
    ? (await import("../document/document.pdf.js")).renderSpecToPdf
    : (await import("../document/document.docx.js")).renderSpecToDocx;
  const bytes = await renderer(spec, "report");
  const { mimeType, extension } = DOCUMENT_FORMAT_META[format === "pdf" ? "PDF" : "DOCX"];
  return { bytes, mimeType, filename: `seo-audit-${spec.subtitle}-${createdAt.toISOString().slice(0, 10)}.${extension}` };
}
