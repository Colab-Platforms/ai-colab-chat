import { auditHtml, type SeoAuditPageContext, type SeoAuditReport } from "./seo-audit.service.js";
import { fetchAuditPage, parseAuditUrl, SeoFetchError } from "./seo-audit.fetch.js";
import type { RenderedAudit } from "./seo-audit.render.js";
import { auditSite, countSameOriginLinks, type SeoSiteReport } from "./seo-audit.site.js";
import type { ReportSeoProgress, SeoAuditProgress } from "./seo-audit.progress.js";

export type SeoAuditMode = "page" | "site" | "rendered" | "expanded";
export type SeoWorkerResult =
  | { mode: "page"; report: SeoAuditReport; pageContext: SeoAuditPageContext }
  | { mode: "rendered"; report: SeoAuditReport & { rendered: RenderedAudit }; pageContext: SeoAuditPageContext }
  | { mode: "site" | "expanded"; report: SeoSiteReport; contexts: SeoAuditPageContext[] };

export type SeoWorkerRequest = { url: string; allowedHosts: string[]; mode: SeoAuditMode; chromePath?: string };
export type SeoWorkerReply = SeoWorkerResult | { error: string; statusCode: number } | { progress: SeoAuditProgress };

process.once("message", async ({ url, allowedHosts, mode, chromePath }: SeoWorkerRequest) => {
  let reply: SeoWorkerReply;
  try {
    if (mode === "site" || mode === "expanded") {
      const onProgress: ReportSeoProgress = (progress) => {
        if (process.connected) process.send?.({ progress }, () => {});
      };
      reply = { mode, ...await auditSite(url, allowedHosts, undefined, { expanded: mode === "expanded", chromePath, onProgress }) };
    } else {
      const { html, robotsHeaders, requestedUrl, finalUrl, statusCode, contentType, contentSecurityPolicy } = await fetchAuditPage(url, allowedHosts);
      const { findings, pageContext } = auditHtml(html, robotsHeaders);
      const report = { requestedUrl, finalUrl, statusCode, findings };
      if (mode === "rendered") {
        let rendered: RenderedAudit;
        let context = pageContext;
        try {
          const { renderAuditPage } = await import("./seo-audit.render.js");
          const result = await renderAuditPage({ url: finalUrl, html, contentType, contentSecurityPolicy, allowedHosts, chromePath });
          const after = auditHtml(result.html, robotsHeaders);
          context = after.pageContext.excerpt ? after.pageContext : pageContext;
          rendered = {
            status: "complete", findings: after.findings, url: result.url, limited: result.limited,
            initialHeading: pageContext.heading, renderedHeading: after.pageContext.heading,
            initialLinks: countSameOriginLinks(html, parseAuditUrl(finalUrl)),
            renderedLinks: countSameOriginLinks(result.html, parseAuditUrl(result.url)),
          };
        } catch {
          rendered = { status: "unavailable", reason: "The isolated browser could not finish within the render limits. The original HTML checks are still available." };
        }
        reply = { mode, report: { ...report, rendered }, pageContext: context };
      } else {
        reply = { mode, report, pageContext };
      }
    }
  } catch (error) {
    reply = error instanceof SeoFetchError
      ? { error: error.message, statusCode: error.statusCode }
      : { error: "The website could not be audited.", statusCode: 502 };
  }
  process.send?.(reply, () => process.disconnect?.());
});
