import { lookup } from "node:dns/promises";
import { get as httpGet, type IncomingMessage } from "node:http";
import { get as httpsGet } from "node:https";
import { BlockList, isIP } from "node:net";
import { checkServerIdentity } from "node:tls";
import { brotliDecompressSync, gunzipSync, inflateSync } from "node:zlib";

const MAX_RESOURCE_BYTES = 512 * 1024;
export const MAX_PAGE_HTML_BYTES = 2 * 1024 * 1024;
const MAX_REDIRECTS = 4;
const REDIRECTS = new Set([301, 302, 303, 307, 308]);
export const SEO_CRAWLER = "ColabAI-SEO-Audit";
const accept = { html: "text/html, application/xhtml+xml", robots: "text/plain", sitemap: "application/xml, text/xml, */*;q=0.5", asset: "*/*", probe: "*/*" };
const decompressors = { gzip: gunzipSync, br: brotliDecompressSync, deflate: inflateSync };
const blocked = new BlockList();

for (const [subnet, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24],
  ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) blocked.addSubnet(subnet, prefix);

blocked.addAddress("168.63.129.16");
for (const [subnet, prefix] of [
  ["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20],
] as const) blocked.addSubnet(subnet, prefix, "ipv6");

const globalIpv6 = new BlockList();
globalIpv6.addSubnet("2000::", 3, "ipv6");

export class SeoFetchError extends Error {
  constructor(message: string, readonly statusCode: number, readonly upstreamStatus?: number) {
    super(message);
  }
}

type Address = { address: string; family: number };
type LookupHost = (hostname: string) => Promise<Address[]>;
const lookupHost: LookupHost = (hostname) => lookup(hostname, { all: true });

function hostnameOf(url: URL) {
  return url.hostname.replace(/^\[|\]$/g, "").replace(/\.$/, "").toLowerCase();
}

export function parseAuditUrl(input: string, base?: URL): URL {
  if (input.length > 2048) throw new SeoFetchError("The page URL is too long.", 400);
  let url: URL;
  try {
    url = new URL(input, base);
  } catch {
    throw new SeoFetchError("Enter a full URL, for example https://example.com.", 400);
  }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.port) {
    throw new SeoFetchError("Use a public HTTP or HTTPS URL on its standard port, without credentials.", 400);
  }
  url.hash = "";
  return url;
}

function isPublicAddress({ address }: Address) {
  const family = isIP(address);
  if (family === 4) return !blocked.check(address);
  return family === 6 && globalIpv6.check(address, "ipv6") && !blocked.check(address, "ipv6");
}

async function resolvePublicAddress(url: URL, resolve: LookupHost, allowedHosts: string[]) {
  const hostname = hostnameOf(url);
  if (!hostname || (allowedHosts.length && !allowedHosts.includes(hostname))) {
    throw new SeoFetchError("This hostname is outside the SEO Assistant's allowed sites.", 400);
  }
  const family = isIP(hostname);
  let addresses: Address[];
  try {
    addresses = family ? [{ address: hostname, family }] : await resolve(hostname);
  } catch {
    throw new SeoFetchError("The website hostname could not be resolved.", 502);
  }
  if (!addresses.length) throw new SeoFetchError("The website hostname could not be resolved.", 502);
  if (addresses.some((address) => !isPublicAddress(address))) {
    throw new SeoFetchError("The SEO Assistant can only reach public websites.", 400);
  }

  // Prefer IPv4 where both families are available, since some hosts lack IPv6 egress.
  return addresses.find((address) => address.family === 4) ?? addresses[0];
}

function requestPage(url: URL, target: Address, signal: AbortSignal, kind: keyof typeof accept): Promise<IncomingMessage> {
  const hostname = hostnameOf(url);
  const get = url.protocol === "https:" ? httpsGet : httpGet;

  return new Promise((resolve, reject) => {
    // Connect to the address we validated. The original hostname is used for
    // HTTP routing and TLS verification, so the connection needs no second DNS lookup.
    const request = get({
      protocol: url.protocol,
      hostname: target.address,
      family: target.family,
      path: url.pathname + url.search,
      servername: isIP(hostname) ? "" : hostname,
      checkServerIdentity: (_name, certificate) => checkServerIdentity(hostname, certificate),
      rejectUnauthorized: true,
      agent: false,
      maxHeaderSize: 16 * 1024,
      signal,
      headers: {
        Host: url.host,
        "Accept": accept[kind],
        "Accept-Encoding": kind === "html" ? "gzip, br, deflate" : "identity",
        "User-Agent": `${SEO_CRAWLER}/1.0`,
      },
    }, resolve);
    request.once("error", reject);
  });
}

async function readBody(response: IncomingMessage, kind: keyof typeof accept, url: URL) {
  const type = response.headers["content-type"] ?? "";
  const mime = type.split(";")[0].trim().toLowerCase();
  if (kind === "html" && mime !== "text/html" && mime !== "application/xhtml+xml") {
    throw new SeoFetchError("This URL did not return an HTML page.", 422);
  }
  // Some SPA hosts return their HTML shell for a missing robots.txt.
  if (kind === "robots" && mime && mime !== "text/plain") return "";
  if (kind === "sitemap" && mime === "text/html") throw new SeoFetchError("This URL returned HTML instead of a sitemap.", 422);
  if (kind === "asset" && !/^(?:text\/|application\/(?:javascript|ecmascript|[\w.+-]*json)$)/.test(mime)) {
    throw new SeoFetchError("The resource is not a supported text asset.", 422);
  }
  const encoding = response.headers["content-encoding"]?.toLowerCase().trim();
  if (encoding && encoding !== "identity"
    && !(kind === "sitemap" && encoding === "gzip")
    && !((kind === "asset" || kind === "html") && Object.hasOwn(decompressors, encoding))) {
    throw new SeoFetchError("The website returned an unsupported response compression.", 422);
  }

  const maxBytes = kind === "html" ? MAX_PAGE_HTML_BYTES : MAX_RESOURCE_BYTES;
  const tooLarge = () => new SeoFetchError(
    kind === "html"
      ? "This page's HTML exceeds the 2 MiB SEO audit limit. Try a lighter page URL or reduce the HTML payload."
      : "The response exceeds the 512 KB audit limit.",
    422,
  );
  if (Number(response.headers["content-length"]) > maxBytes) throw tooLarge();
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of response) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += bytes.length;
    if (size > maxBytes) throw tooLarge();
    chunks.push(bytes);
  }

  const charset = type.match(/;\s*charset\s*=\s*"?([^";\s]+)/i)?.[1] || "utf-8";
  let decoder: TextDecoder;
  try {
    decoder = new TextDecoder(charset);
  } catch {
    throw new SeoFetchError("The website returned an unsupported HTML character encoding.", 422);
  }
  let bytes = Buffer.concat(chunks, size);
  const gzippedFile = kind === "sitemap" && url.pathname.toLowerCase().endsWith(".gz")
    && bytes[0] === 0x1f && bytes[1] === 0x8b;
  if (gzippedFile || (encoding && encoding !== "identity")) {
    try {
      const decode = gzippedFile ? gunzipSync : decompressors[encoding as keyof typeof decompressors];
      bytes = decode(bytes, { maxOutputLength: maxBytes });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ERR_BUFFER_TOO_LARGE") throw tooLarge();
      throw new SeoFetchError("The website returned an invalid compressed response.", 422);
    }
  }
  return decoder.decode(bytes);
}

interface ResourceOptions {
  kind: keyof typeof accept;
  allowedHosts: string[];
  origin?: string;
  signal?: AbortSignal;
  beforeRequest?: (url: URL) => Promise<void>;
}

export interface SeoRedirect { from: string; status: number; to: string }

interface AuditResource {
  body: string;
  requestedUrl: string;
  finalUrl: string;
  statusCode: number;
  contentType?: string;
  contentSecurityPolicy?: string;
  robotsHeaders: string[];
  redirects?: SeoRedirect[];
}

export async function fetchAuditPage(
  input: string,
  allowedHosts: string[] = [],
  dependencies = { lookupHost, requestPage },
) {
  const { body, ...response } = await fetchAuditResource(input, { kind: "html", allowedHosts }, dependencies);
  return { ...response, html: body };
}

export async function fetchAuditResource(
  input: string,
  options: ResourceOptions,
  dependencies = { lookupHost, requestPage },
): Promise<AuditResource> {
  const { kind, origin, allowedHosts, beforeRequest } = options;
  const requestDeadline = AbortSignal.timeout(options.signal ? 4_000 : 8_000);
  const signal = options.signal ? AbortSignal.any([options.signal, requestDeadline]) : requestDeadline;
  let url = parseAuditUrl(input);
  const requestedUrl = url.href;
  const chain: NonNullable<AuditResource["redirects"]> = [];

  try {
    for (let redirects = 0; ; redirects++) {
      signal.throwIfAborted();
      if (origin && url.origin !== origin) throw new SeoFetchError("The page redirected outside the audited site.", 422);
      const target = await resolvePublicAddress(url, dependencies.lookupHost, allowedHosts);
      await beforeRequest?.(url);
      signal.throwIfAborted();
      const response = await dependencies.requestPage(url, target, signal, kind);
      try {
        const statusCode = response.statusCode ?? 502;
        if (REDIRECTS.has(statusCode)) {
          if (kind === "asset") throw new SeoFetchError("Redirected render assets are outside this check.", 422);
          if (redirects === MAX_REDIRECTS || !response.headers.location) {
            throw new SeoFetchError("The website returned too many redirects or an incomplete redirect.", 422);
          }
          const next = parseAuditUrl(response.headers.location, url);
          chain.push({ from: url.href, status: statusCode, to: next.href });
          url = next;
          continue;
        }
        if (statusCode !== 200 && kind === "html") throw new SeoFetchError(`The website returned HTTP ${statusCode}.`, 422, statusCode);
        const body = statusCode === 200 && kind !== "probe" ? await readBody(response, kind, url) : "";
        return {
          body, requestedUrl, finalUrl: url.href, statusCode,
          contentType: response.headers["content-type"]?.split(";")[0].trim().toLowerCase(),
          contentSecurityPolicy: response.headersDistinct["content-security-policy"]?.join(", "),
          robotsHeaders: response.headersDistinct["x-robots-tag"] ?? [],
          redirects: chain,
        };
      } finally {
        response.destroy();
      }
    }
  } catch (error) {
    if (error instanceof SeoFetchError) throw error;
    if (signal.aborted) throw new SeoFetchError("The website took too long to respond.", 504);
    throw new SeoFetchError("The website could not be reached or the connection ended early.", 502);
  }
}
