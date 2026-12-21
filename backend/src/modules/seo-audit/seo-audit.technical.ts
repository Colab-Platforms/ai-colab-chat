import { randomUUID } from "node:crypto";
import { isIP } from "node:net";
import { fetchAuditResource, type SeoRedirect, SeoFetchError } from "./seo-audit.fetch.js";
import type { SeoAuditFinding } from "./seo-audit.service.js";

const MAX_EXTRA_LINK_PROBES = 12;

export interface SeoUrlCheck {
  url: string;
  finalUrl?: string;
  status: number | null;
  redirects: SeoRedirect[];
  reason?: string;
}

export interface SeoTechnicalReport {
  linksChecked: number;
  linksDiscovered: number;
  brokenLinks: { from: string[]; url: string; status: number }[];
  sitemapWithoutObservedLink: string[];
  redirectChecks: (SeoUrlCheck & { label: string })[];
  missingPage: SeoUrlCheck;
  findings: SeoAuditFinding[];
}

export function siteHostname(url: URL) {
  return url.hostname.replace(/^www\./, "").replace(/\.$/, "");
}

interface Input {
  entry: URL;
  allowedHosts: string[];
  links: Map<string, Set<string>>;
  sitemapUrls: Set<string>;
  pageStatuses: Map<string, SeoUrlCheck>;
  ensureCrawlAllowed: (url: URL, signal: AbortSignal) => Promise<void>;
  fetch: typeof fetchAuditResource;
}

export async function auditSiteTechnical(input: Input): Promise<SeoTechnicalReport> {
  const { entry, links, sitemapUrls, pageStatuses } = input;
  const signal = AbortSignal.timeout(8_000);
  async function probe(url: string, sameOrigin = true): Promise<SeoUrlCheck> {
    try {
      const response = await input.fetch(url, {
        kind: "probe", allowedHosts: input.allowedHosts, signal,
        origin: sameOrigin ? entry.origin : undefined,
        beforeRequest: async (hop) => {
          if (siteHostname(hop) !== siteHostname(entry)) throw new SeoFetchError("Redirect outside the audited site.", 422);
          await input.ensureCrawlAllowed(hop, signal);
        },
      });
      return { url, finalUrl: response.finalUrl, status: response.statusCode, redirects: response.redirects ?? [] };
    } catch (error) {
      return { url, status: null, redirects: [], reason: error instanceof SeoFetchError ? error.message : "This URL could not be verified." };
    }
  }

  const variants: { label: string; url: string }[] = [];
  const schemeVariant = new URL(entry);
  schemeVariant.protocol = entry.protocol === "https:" ? "http:" : "https:";
  variants.push({ label: "HTTP / HTTPS", url: schemeVariant.href });
  if (!isIP(entry.hostname.replace(/^\[|\]$/g, ""))) {
    const wwwVariant = new URL(entry);
    wwwVariant.hostname = entry.hostname.startsWith("www.") ? siteHostname(entry) : `www.${siteHostname(entry)}`;
    variants.push({ label: "www / non-www", url: wwwVariant.href });
  }
  const innerPage = [...pageStatuses.values()].find(({ url, status }) => status === 200 && new URL(url).pathname !== "/");
  if (innerPage) {
    const slashVariant = new URL(innerPage.finalUrl ?? innerPage.url);
    if (slashVariant.pathname !== "/") {
      slashVariant.pathname = slashVariant.pathname.endsWith("/") ? slashVariant.pathname.slice(0, -1) : `${slashVariant.pathname}/`;
      variants.push({ label: "Trailing slash", url: slashVariant.href });
    }
  }

  const missingUrl = new URL(`/colab-audit-missing-${randomUUID()}`, entry.origin).href;
  const unresolved = [...links.keys()].filter((url) => !pageStatuses.has(url)).slice(0, MAX_EXTRA_LINK_PROBES);
  const technicalChecks = await Promise.all([
    ...variants.map(async ({ label, url }) => ({ label, ...await probe(url, false) })),
    probe(missingUrl),
  ]);
  const missingPage = technicalChecks.pop()!;
  const redirectChecks = technicalChecks.filter((check): check is SeoTechnicalReport["redirectChecks"][number] => "label" in check);
  for (let index = 0; index < unresolved.length && !signal.aborted; index += 3) {
    const results = await Promise.all(unresolved.slice(index, index + 3).map((url) => probe(url)));
    for (const result of results) pageStatuses.set(result.url, result);
  }

  const checkedLinks = [...links].flatMap(([url, sources]) => {
    const status = pageStatuses.get(url)?.status;
    return status == null ? [] : [{ url, from: [...sources].slice(0, 5), status }];
  });
  const brokenLinks = checkedLinks.filter(({ status }) => status === 404 || status === 410 || status >= 500);
  const sitemapWithoutObservedLink = [...sitemapUrls].filter((url) => url !== entry.href && !links.has(url));
  const findings: SeoAuditFinding[] = [];
  if (brokenLinks.length) findings.push({
    id: "site:broken-links", label: "Broken internal link targets", status: "issue",
    evidence: brokenLinks.slice(0, 3).map(({ url, status }) => `HTTP ${status} · ${url}`).join(" | ").slice(0, 600),
    issue: "Update the links on the listed source pages or restore the intended destination.",
  });
  if (sitemapWithoutObservedLink.length) findings.push({
    id: "site:sitemap-links", label: "Sitemap URLs without an observed link", status: "issue",
    evidence: `${sitemapWithoutObservedLink.length} sitemap URLs had no incoming link in the pages inspected.`,
    issue: "Check whether important pages are linked from relevant navigation or content. This audit covers a sample of pages.",
  });
  if (missingPage.status === 200) findings.push({
    id: "site:missing-page", label: "Possible soft 404", status: "issue",
    evidence: `A generated missing URL returned HTTP 200 · ${missingPage.finalUrl ?? missingUrl}`,
    issue: "Return an HTTP 404 or 410 for nonexistent pages and keep a useful error page for visitors.",
  });

  return { linksChecked: checkedLinks.length, linksDiscovered: links.size, brokenLinks, sitemapWithoutObservedLink, redirectChecks, missingPage, findings };
}
