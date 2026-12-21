import { defaultTreeAdapter, parse, type DefaultTreeAdapterTypes } from "parse5";
import robotsParser from "robots-parser";
import { SaxesParser } from "saxes";
import { fetchAuditResource, parseAuditUrl, SEO_CRAWLER, SeoFetchError, type SeoRedirect } from "./seo-audit.fetch.js";
import { inspectPageHtml, type SeoPageInventory } from "./seo-audit.inventory.js";
import type { RenderedAudit } from "./seo-audit.render.js";
import type { ReportSeoProgress } from "./seo-audit.progress.js";
import { auditHtml, type SeoAuditPageContext, type SeoAuditReport } from "./seo-audit.service.js";
import { auditSiteTechnical, siteHostname, type SeoTechnicalReport, type SeoUrlCheck } from "./seo-audit.technical.js";

export const MAX_SITE_PAGES = 5;
const EXPANDED_SITE_PAGES = 15;
const MAX_SITEMAPS = 3;
const MAX_CANDIDATES = 60;

type Source = "submitted" | "sitemap" | "link";
interface SitePage extends SeoAuditReport {
  source: Source;
  redirects?: SeoRedirect[];
  inventory?: SeoPageInventory;
  rendered?: RenderedAudit;
  renderedInventory?: SeoPageInventory;
}

export interface SeoSiteReport {
  requestedUrl: string;
  finalUrl: string;
  maxPages: number;
  pages: SitePage[];
  skipped: { url: string; reason: string; status?: number }[];
  discovery: { sitemapsRead: number; sitemapPages: number; linkedPages: number };
  limit: "pages" | "time" | null;
  technical?: SeoTechnicalReport;
}

export function readSitemap(xml: string) {
  const parser = new SaxesParser({ xmlns: true });
  const stack: { name: string; namespace: string }[] = [];
  const locations: string[] = [];
  let index = false;
  let location: string | null = null;
  let namespace = "";
  parser.on("doctype", () => { throw new Error("Sitemaps must not contain a document type."); });
  parser.on("opentag", ({ local, uri }) => {
    stack.push({ name: local, namespace: uri });
    if (stack.length === 1) {
      index = local === "sitemapindex";
      if (!index && local !== "urlset") throw new Error("Unrecognized sitemap root.");
      namespace = uri;
    }
    if (stack.length === 3 && stack[1].name === (index ? "sitemap" : "url")
      && stack[1].namespace === namespace && local === "loc" && uri === namespace) location = "";
  });
  const append = (text: string) => {
    if (location !== null && location.length <= 2048) location = (location + text).slice(0, 2049);
  };
  parser.on("text", append);
  parser.on("cdata", append);
  parser.on("closetag", () => {
    if (stack.length === 3 && location !== null) {
      if (locations.length < MAX_CANDIDATES && location.trim()) locations.push(location.trim());
      location = null;
    }
    stack.pop();
  });
  parser.write(xml).close();
  return { index, locations };
}

function sameOriginUrl(value: string, base: URL, origin: string) {
  try {
    const url = parseAuditUrl(value, base);
    return url.origin === origin ? url.href : null;
  } catch {
    return null;
  }
}

function pageLinks(html: string, pageUrl: URL, add: (value: string, base: URL) => void) {
  const stack: DefaultTreeAdapterTypes.Node[] = [parse(html)];
  let base = pageUrl;
  let foundBase = false;
  while (stack.length) {
    const node = stack.pop()!;
    if (defaultTreeAdapter.isElementNode(node) && (node.tagName === "a" || node.tagName === "base")) {
      const href = node.attrs.find(({ name }) => name === "href")?.value.trim();
      if (href && node.tagName === "base" && !foundBase) {
        foundBase = true;
        try { base = new URL(href, pageUrl); } catch { /* Use the page URL for a malformed base. */ }
      } else if (href && node.tagName === "a" && !href.startsWith("#")) {
        add(href, base);
      }
    }
    if ("childNodes" in node) {
      for (let index = node.childNodes.length - 1; index >= 0; index--) stack.push(node.childNodes[index]);
    }
  }
}

export function countSameOriginLinks(html: string, pageUrl: URL) {
  const links = new Set<string>();
  pageLinks(html, pageUrl, (value, base) => {
    const url = sameOriginUrl(value, base, pageUrl.origin);
    if (url && url !== pageUrl.href) links.add(url);
  });
  return links.size;
}

export async function auditSite(
  input: string,
  allowedHosts: string[],
  fetch = fetchAuditResource,
  options: { expanded?: boolean; chromePath?: string; onProgress?: ReportSeoProgress } = {},
) {
  const { expanded, chromePath, onProgress } = options;
  const maxPages = expanded ? EXPANDED_SITE_PAGES : MAX_SITE_PAGES;
  const signal = AbortSignal.timeout(expanded ? 25_000 : 22_000);
  const policies = new Map<string, ReturnType<typeof robotsParser>>();
  const ensureCrawlAllowed = async (url: URL, deadline = signal) => {
    let policy = policies.get(url.origin);
    if (!policy) {
      try {
        const robotsUrl = new URL("/robots.txt", url.origin);
        const robots = await fetch(robotsUrl.href, {
          kind: "robots", allowedHosts, signal: deadline,
          beforeRequest: async (hop) => {
            if (siteHostname(hop) !== siteHostname(url)) {
              throw new SeoFetchError("robots.txt redirected outside the audited site.", 422);
            }
          },
        });
        const missing = robots.statusCode >= 400 && robots.statusCode < 500 && robots.statusCode !== 429;
        if (robots.statusCode !== 200 && !missing) throw new Error("Robots policy unavailable");
        policy = robotsParser(robotsUrl.href, robots.body);
        policies.set(url.origin, policy);
      } catch {
        throw new SeoFetchError("robots.txt could not be checked for this site. Try a single-page audit or try again later.", 422);
      }
    }
    if (policy.isAllowed(url.href, SEO_CRAWLER) === false) {
      throw new SeoFetchError("This URL is disallowed by the site's robots.txt.", 422);
    }
  };

  const initial = parseAuditUrl(input);
  onProgress?.({ step: "robots", status: "running" });
  const entry = await fetch(initial.href, {
    kind: "html", allowedHosts, signal,
    beforeRequest: async (url) => {
      if (siteHostname(url) !== siteHostname(initial)) throw new SeoFetchError("The starting page redirected to another site.", 422);
      await ensureCrawlAllowed(url);
      onProgress?.({ step: "robots", status: "complete" });
      onProgress?.({ step: "fetch", status: "running" });
    },
  });
  onProgress?.({ step: "fetch", status: "complete" });
  const start = new URL(entry.finalUrl);
  const origin = start.origin;
  const candidates = new Map<string, Exclude<Source, "submitted">>();
  const visited = new Set([entry.requestedUrl, entry.finalUrl]);
  const pages: SitePage[] = [];
  const contexts: SeoAuditPageContext[] = [];
  const skipped: SeoSiteReport["skipped"] = [];
  const discovery = { sitemapsRead: 0, sitemapPages: 0, linkedPages: 0 };
  const sitemapUrls = new Set<string>();
  const links = new Map<string, Set<string>>();
  const pageStatuses = new Map<string, SeoUrlCheck>();
  const renderCandidates: { page: SitePage; snapshot: typeof entry; contextIndex: number; loading: boolean }[] = [];
  const add = (value: string, base: URL, source: Exclude<Source, "submitted">) => {
    if (candidates.size >= MAX_CANDIDATES) return;
    const url = sameOriginUrl(value, base, origin);
    if (!url || visited.has(url) || candidates.has(url)) return;
    candidates.set(url, source);
    if (source === "sitemap") discovery.sitemapPages++;
    else discovery.linkedPages++;
  };
  const keepPage = (snapshot: typeof entry, source: Source) => {
    const { body, robotsHeaders, requestedUrl, finalUrl, statusCode } = snapshot;
    const { findings, pageContext } = auditHtml(body, robotsHeaders);
    const page: SitePage = { requestedUrl, finalUrl, statusCode, source, findings };
    if (expanded) {
      page.redirects = snapshot.redirects;
      const inspected = inspectPageHtml(body);
      page.inventory = inspected.inventory;
      page.findings.push(...inspected.findings);
      const loading = /^\s*(?:loading|please wait)(?:\b|…)/i.test(pageContext.excerpt);
      if (inspected.inventory.hasScripts && (loading || inspected.inventory.approximateWords < 30)) {
        renderCandidates.push({ page, snapshot, contextIndex: contexts.length, loading });
        renderCandidates.sort((a, b) => Number(b.loading) - Number(a.loading));
        if (renderCandidates.length > 2) renderCandidates.pop();
      }
      const check = { url: requestedUrl, finalUrl, status: statusCode, redirects: snapshot.redirects ?? [] };
      pageStatuses.set(requestedUrl, check);
      if (finalUrl !== requestedUrl && !pageStatuses.has(finalUrl)) {
        pageStatuses.set(finalUrl, { url: finalUrl, finalUrl, status: statusCode, redirects: [] });
      }
    }
    pages.push(page);
    contexts.push(pageContext);
    pageLinks(body, new URL(finalUrl), (link, base) => {
      add(link, base, "link");
      if (!expanded) return;
      const target = sameOriginUrl(link, base, origin);
      if (!target || target === finalUrl) return;
      const sources = links.get(target);
      if (sources) sources.add(finalUrl);
      else if (links.size < 180) links.set(target, new Set([finalUrl]));
    });
  };

  const robotsSitemaps = policies.get(origin)?.getSitemaps() ?? [];
  onProgress?.({ step: "sitemap", status: "running" });
  const sitemaps = [...robotsSitemaps.slice(0, MAX_CANDIDATES), "/sitemap.xml"];
  const checkedSitemaps = new Set<string>();
  for (let attempted = 0; sitemaps.length && attempted < MAX_SITEMAPS && !signal.aborted;) {
    const sitemap = sameOriginUrl(sitemaps.shift()!, start, origin);
    if (!sitemap || checkedSitemaps.has(sitemap)) continue;
    checkedSitemaps.add(sitemap);
    attempted++;
    try {
      const resource = await fetch(sitemap, { kind: "sitemap", allowedHosts, origin, signal, beforeRequest: ensureCrawlAllowed });
      if (resource.statusCode !== 200) continue;
      checkedSitemaps.add(resource.finalUrl);
      const { index, locations } = readSitemap(resource.body);
      discovery.sitemapsRead++;
      const base = new URL(resource.finalUrl);
      if (index) sitemaps.unshift(...locations.map((value) => sameOriginUrl(value, base, origin)).filter((value) => value !== null));
      else for (const location of locations) {
        add(location, base, "sitemap");
        const target = expanded && sameOriginUrl(location, base, origin);
        if (target && sitemapUrls.size < MAX_CANDIDATES) sitemapUrls.add(target);
      }
      if (candidates.size >= maxPages - 1) break;
    } catch {
      // Sitemap discovery is optional. Same-origin links still supply candidates.
    }
  }

  onProgress?.({
    step: "sitemap", status: discovery.sitemapsRead ? "complete" : "partial",
    detail: discovery.sitemapsRead ? `${discovery.sitemapsRead} read` : "No usable sitemap read",
  });
  const reportPages = (status: "running" | "complete" | "partial") => {
    onProgress?.({
      step: "pages", status,
      detail: `${pages.length} checked${skipped.length ? `, ${skipped.length} skipped` : ""}`,
    });
  };
  keepPage(entry, "submitted");
  reportPages("running");
  let attempts = 1;
  for (const [url, source] of candidates) {
    if (signal.aborted || attempts >= maxPages) break;
    if (visited.has(url)) continue;
    visited.add(url);
    try {
      await ensureCrawlAllowed(new URL(url));
      attempts++;
      const page = await fetch(url, { kind: "html", allowedHosts, origin, signal, beforeRequest: ensureCrawlAllowed });
      if (page.finalUrl !== url && visited.has(page.finalUrl)) {
        if (expanded) pageStatuses.set(url, { url, finalUrl: page.finalUrl, status: page.statusCode, redirects: page.redirects ?? [] });
        continue;
      }
      visited.add(page.finalUrl);
      keepPage(page, source);
    } catch (error) {
      const status = error instanceof SeoFetchError ? error.upstreamStatus : undefined;
      if (expanded && status) pageStatuses.set(url, { url, status, redirects: [] });
      skipped.push({ url, status, reason: error instanceof SeoFetchError ? error.message : "This page could not be audited." });
    }
    reportPages("running");
  }

  const remaining = [...candidates.keys()].some((url) => !visited.has(url));
  reportPages(signal.aborted || remaining || skipped.length ? "partial" : "complete");
  const report: SeoSiteReport = {
    requestedUrl: entry.requestedUrl, finalUrl: entry.finalUrl, maxPages,
    pages, skipped, discovery, limit: signal.aborted ? "time" : remaining ? "pages" : null,
  };
  if (expanded) {
    onProgress?.({ step: "technical", status: "running" });
    report.technical = await auditSiteTechnical({ entry: start, allowedHosts, links, sitemapUrls, pageStatuses, ensureCrawlAllowed, fetch });
    onProgress?.({ step: "technical", status: "complete" });
    let fullyRendered = 0;
    for (const { page, snapshot, contextIndex } of renderCandidates) {
      onProgress?.({ step: "render", status: "running", detail: new URL(page.finalUrl).pathname.slice(0, 160) });
      try {
        const { renderAuditPage } = await import("./seo-audit.render.js");
        const result = await renderAuditPage({
          url: page.finalUrl, html: snapshot.body, allowedHosts, chromePath,
          contentType: snapshot.contentType, contentSecurityPolicy: snapshot.contentSecurityPolicy,
        });
        const after = auditHtml(result.html, snapshot.robotsHeaders);
        const inspected = inspectPageHtml(result.html);
        page.renderedInventory = inspected.inventory;
        const before = contexts[contextIndex];
        const initialLinks = countSameOriginLinks(snapshot.body, parseAuditUrl(page.finalUrl));
        const renderedLinks = countSameOriginLinks(result.html, parseAuditUrl(result.url));
        page.rendered = {
          status: "complete", url: result.url, findings: after.findings, limited: result.limited,
          initialHeading: before.heading, renderedHeading: after.pageContext.heading, initialLinks, renderedLinks,
        };
        if (!result.limited) fullyRendered++;
        if ((!before.heading && after.pageContext.heading) || renderedLinks > initialLinks) page.findings.push({
          id: "render-dependent", label: "Content discovered after JavaScript", status: "issue",
          evidence: `Links ${initialLinks} → ${renderedLinks}. Initial heading ${before.heading || "missing"}; rendered heading ${after.pageContext.heading || "missing"}.`,
          issue: "Consider serving essential headings and navigation in initial HTML so consumers can discover them without running JavaScript.",
        });
        if (inspected.inventory.missingAltCount > (page.inventory?.missingAltCount ?? 0)) {
          const finding = inspected.findings.find(({ id }) => id === "missing-alt");
          if (finding) page.findings.push({ ...finding, id: "rendered-missing-alt", label: "Image alt attributes after JavaScript" });
        }
        if (after.pageContext.excerpt) contexts[contextIndex] = after.pageContext;
      } catch {
        page.rendered = { status: "unavailable", reason: "The browser did not complete the snapshot. The initial HTML was checked." };
      }
    }
    onProgress?.({
      step: "render",
      status: !renderCandidates.length ? "skipped" : fullyRendered === renderCandidates.length ? "complete" : "partial",
      detail: renderCandidates.length ? `${fullyRendered} of ${renderCandidates.length} fully rendered` : "No candidate pages",
    });
  }
  return { report, contexts };
}
