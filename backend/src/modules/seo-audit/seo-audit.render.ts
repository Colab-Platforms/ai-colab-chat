import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import puppeteer, { type Browser, type HTTPRequest } from "puppeteer";
import { fetchAuditResource, MAX_PAGE_HTML_BYTES, parseAuditUrl, SEO_CRAWLER } from "./seo-audit.fetch.js";
import type { SeoAuditFinding } from "./seo-audit.service.js";

const TEXT_RESOURCES = new Set(["script", "stylesheet", "xhr", "fetch"]);
const MAX_ASSETS = 14;

interface RenderInput {
  url: string;
  html: string;
  contentType?: string;
  contentSecurityPolicy?: string;
  allowedHosts: string[];
  chromePath?: string;
}

export type RenderedAudit =
  | {
      status: "complete";
      findings: SeoAuditFinding[];
      url: string;
      initialHeading: string;
      renderedHeading: string;
      initialLinks: number;
      renderedLinks: number;
      limited: boolean;
    }
  | { status: "unavailable"; reason: string };

export async function renderAuditPage(input: RenderInput, fetchAsset = fetchAuditResource) {
  const origin = new URL(input.url).origin;
  // A deny-only proxy backs up offline Chromium mode. Only the validated
  // Node fetcher can supply content to the intercepted browser requests.
  const denyProxy = createServer((_req, res) => res.writeHead(403).end());
  denyProxy.on("connect", (_req, socket) => socket.destroy());
  const deadline = AbortSignal.timeout(7_000);
  let browser: Browser | undefined;
  let requestedAssets = 0;
  let limited = false;

  const stopBrowser = () => browser?.process()?.kill();
  try {
    denyProxy.listen(0, "127.0.0.1");
    await once(denyProxy, "listening");
    const port = (denyProxy.address() as AddressInfo).port;
    browser = await puppeteer.launch({
      executablePath: input.chromePath || undefined,
      headless: true,
      pipe: true,
      ignoreDefaultArgs: ["--disable-popup-blocking"],
      timeout: 4_000,
      protocolTimeout: 6_000,
      args: [
        `--proxy-server=http://127.0.0.1:${port}`,
        "--proxy-bypass-list=<-loopback>",
        "--host-resolver-rules=MAP * ~NOTFOUND",
        "--disable-background-networking",
        "--disable-quic",
        "--force-webrtc-ip-handling-policy=disable_non_proxied_udp",
      ],
    });
    deadline.addEventListener("abort", stopBrowser, { once: true });
    if (deadline.aborted) throw deadline.reason;

    const page = await browser.newPage();
    await page.setUserAgent(`${SEO_CRAWLER}/1.0`);
    await page.setCacheEnabled(false);
    await page.setBypassServiceWorker(true);
    await page.setOfflineMode(true);
    await page.setRequestInterception(true);
    page.on("pageerror", () => { limited = true; });
    let documentServed = false;

    async function handle(request: HTTPRequest) {
      if (request.isInterceptResolutionHandled()) return;
      const resourceType = request.resourceType();
      if (!documentServed && request.isNavigationRequest() && request.method() === "GET" && request.url() === input.url) {
        documentServed = true;
        await request.respond({
          status: 200,
          contentType: `${input.contentType || "text/html"}; charset=utf-8`,
          ...(input.contentSecurityPolicy ? { headers: { "content-security-policy": input.contentSecurityPolicy } } : {}),
          body: input.html,
        });
        return;
      }
      if (!TEXT_RESOURCES.has(resourceType)) {
        if (request.isNavigationRequest() || resourceType === "websocket") limited = true;
        await request.abort();
        return;
      }

      try {
        const url = parseAuditUrl(request.url());
        if (url.origin !== origin || request.method() !== "GET" || requestedAssets >= MAX_ASSETS) {
          throw new Error("Outside the rendered audit resource limits");
        }
        requestedAssets++;
        const asset = await fetchAsset(url.href, { kind: "asset", allowedHosts: input.allowedHosts, origin, signal: deadline });
        if (asset.statusCode !== 200 || !asset.contentType) throw new Error("Asset unavailable");
        await request.respond({
          status: 200,
          contentType: `${asset.contentType}; charset=utf-8`,
          headers: { "x-content-type-options": "nosniff" },
          body: asset.body,
        });
      } catch {
        limited = true;
        if (!request.isInterceptResolutionHandled()) await request.abort();
      }
    }
    page.on("request", (request) => { void handle(request).catch(() => { limited = true; }); });

    await page.goto(input.url, { waitUntil: "domcontentloaded", timeout: 4_000, signal: deadline });
    await page.waitForNetworkIdle({ idleTime: 450, timeout: 1_500, signal: deadline })
      .catch(() => { limited = true; });
    deadline.throwIfAborted();
    const html = await page.evaluate((limit) => {
      const { document } = globalThis as typeof globalThis & {
        document: { documentElement: { outerHTML: string } | null };
      };
      const element = document.documentElement;
      return element ? element.outerHTML.slice(0, limit + 1) : "";
    }, MAX_PAGE_HTML_BYTES);
    if (!html || Buffer.byteLength(html) > MAX_PAGE_HTML_BYTES || new URL(page.url()).origin !== origin) {
      throw new Error("Rendered page outside audit limits");
    }
    return { html, limited, url: page.url() };
  } finally {
    deadline.removeEventListener("abort", stopBrowser);
    try {
      await browser?.close().catch(stopBrowser);
    } finally {
      denyProxy.closeAllConnections();
      denyProxy.close();
    }
  }
}
