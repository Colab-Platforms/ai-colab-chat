import assert from "node:assert/strict";
import { test } from "node:test";
import { SeoFetchError } from "./seo-audit.fetch.js";
import type { SeoAuditProgress } from "./seo-audit.progress.js";
import { auditSite, countSameOriginLinks, readSitemap } from "./seo-audit.site.js";

test("reads sitemap locations while ignoring image URLs and rejecting a document type", () => {
  const { index, locations } = readSitemap(`<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
    xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
    <url><loc>https://example.com/items?a=1&amp;b=2</loc>
    <image:image><image:loc>https://example.com/picture.png</image:loc></image:image></url>
  </urlset>`);
  assert.equal(index, false);
  assert.deepEqual(locations, ["https://example.com/items?a=1&b=2"]);
  assert.throws(() => readSitemap("<!DOCTYPE urlset><urlset/>"), /document type/);
});

test("uses robots.txt, reads a sitemap index, and audits at most five same-origin pages", async () => {
  const contacted: string[] = [];
  const site = "https://example.com";
  const result = await auditSite(site, [], async (address, options) => {
    const url = new URL(address);
    await options.beforeRequest?.(url);
    contacted.push(url.href);
    const sitemapIndex = `<sitemapindex><sitemap><loc>${site}/child.xml</loc></sitemap></sitemapindex>`;
    const entries = [`${site}/private`, `${site}/one`, `${site}/two`, `${site}/three`, `${site}/four`, "https://other.example/outside"];
    const map = `<urlset>${entries.map((entry) => `<url><loc>${entry}</loc></url>`).join("")}</urlset>`;
    const body = url.pathname === "/robots.txt" ? `User-agent: *\nDisallow: /private\nSitemap: ${site}/index.xml`
      : url.pathname === "/index.xml" ? sitemapIndex
      : url.pathname === "/child.xml" ? map
      : '<title>Example shop</title><a href="/linked#top">More</a><a href="https://other.example/">External</a>';
    return { body, requestedUrl: url.href, finalUrl: url.href, statusCode: 200, robotsHeaders: [] };
  });
  assert.deepEqual(result.report.pages.map(({ finalUrl, source }) => [new URL(finalUrl).pathname, source]), [
    ["/", "submitted"], ["/one", "sitemap"], ["/two", "sitemap"], ["/three", "sitemap"], ["/four", "sitemap"],
  ]);
  assert.deepEqual(result.report.discovery, { sitemapsRead: 2, sitemapPages: 5, linkedPages: 1 });
  assert.equal(result.report.limit, "pages");
  assert.equal(result.report.skipped.length, 1);
  assert.match(result.report.skipped[0].reason, /robots.txt/);
  assert.ok(contacted.every((url) => url.startsWith(site) && !url.includes("/private")));
  assert.equal(result.contexts.length, result.report.pages.length);
});

test("continues with same-site HTML links when the sitemap is missing", async () => {
  const site = "https://example.com";
  const result = await auditSite(site, [], async (address, options) => {
    const url = new URL(address);
    await options.beforeRequest?.(url);
    const isHtml = options.kind === "html";
    return {
      body: isHtml ? '<title>Shop</title><a href="/shop">Shop</a><a href="/shop#same">Same page</a>' : "",
      requestedUrl: url.href, finalUrl: url.href, statusCode: isHtml ? 200 : 404, robotsHeaders: [],
    };
  });
  assert.deepEqual(result.report.pages.map(({ source }) => source), ["submitted", "link"]);
  assert.equal(result.report.discovery.linkedPages, 1);
  assert.equal(result.report.discovery.sitemapsRead, 0);
  assert.equal(result.report.limit, null);
});

test("counts distinct same-origin links while excluding the current page", () => {
  const page = new URL("https://example.com/shop");
  const html = '<a href="/shop#top">Current</a><a href="/about">About</a><a href="/about#top">Duplicate</a>'
    + '<a href="https://other.example/">External</a><a href="/contact">Contact</a>';
  assert.equal(countSameOriginLinks(html, page), 2);
});

test("expanded audit records source links, HTTP status, and missing-page evidence across nine published pages", async () => {
  const site = "https://example.com";
  const activity: SeoAuditProgress[] = [];
  const paths = Array.from({ length: 7 }, (_, index) => `/page-${index + 1}`);
  const sitemap = `<urlset>${[...paths, "/unlinked"].map((path) => `<url><loc>${site}${path}</loc></url>`).join("")}</urlset>`;
  const result = await auditSite(site, [], async (address, options) => {
    const url = new URL(address);
    await options.beforeRequest?.(url);
    const broken = url.pathname === "/broken";
    if (options.kind === "html" && broken) throw new SeoFetchError("HTTP 404", 422, 404);
    const body = options.kind === "sitemap" ? sitemap
      : options.kind === "html" ? `<title>Published page</title><h1>Page</h1>${url.pathname === "/" ? [...paths, "/broken"].map((path) => `<a href="${path}">Link</a>`).join("") : ""}`
      : "";
    return {
      body, requestedUrl: url.href, finalUrl: url.href, robotsHeaders: [],
      statusCode: options.kind === "robots" || broken ? 404 : 200,
    };
  }, { expanded: true, onProgress: (progress) => activity.push(progress) });
  assert.equal(result.report.pages.length, 9);
  assert.equal(result.report.maxPages, 15);
  assert.equal(result.report.skipped[0].status, 404);
  assert.ok(result.report.pages.every(({ inventory }) => inventory?.h1Count === 1));
  assert.deepEqual(result.report.technical?.brokenLinks, [{ url: `${site}/broken`, from: [`${site}/`], status: 404 }]);
  assert.deepEqual(result.report.technical?.sitemapWithoutObservedLink, [`${site}/unlinked`]);
  assert.ok(result.report.technical?.findings.some(({ id }) => id === "site:missing-page"));
  assert.deepEqual([...new Set(activity.map(({ step }) => step))], ["robots", "fetch", "sitemap", "pages", "technical", "render"]);
  const latest = new Map(activity.map((progress) => [progress.step, progress]));
  assert.deepEqual(latest.get("pages"), { step: "pages", status: "partial", detail: "9 checked, 1 skipped" });
  assert.equal(latest.get("render")?.status, "skipped");
});

test("can read robots.txt through a same-site www redirect before crawling", async () => {
  const site = "https://example.com";
  const report = await auditSite(site, [], async (address, options) => {
    const url = new URL(address);
    await options.beforeRequest?.(url);
    if (options.kind === "robots") {
      assert.equal(options.origin, undefined);
      await options.beforeRequest?.(new URL("https://www.example.com/robots.txt"));
      await assert.rejects(options.beforeRequest!(new URL("https://other.example/robots.txt")), /outside the audited site/);
    }
    return {
      body: options.kind === "html" ? "<title>Example</title>" : "",
      requestedUrl: url.href, finalUrl: url.href, statusCode: options.kind === "html" ? 200 : 404, robotsHeaders: [],
    };
  });
  assert.equal(report.report.pages.length, 1);
});
