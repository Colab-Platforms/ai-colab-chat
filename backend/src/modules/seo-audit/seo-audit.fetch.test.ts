import assert from "node:assert/strict";
import { IncomingMessage } from "node:http";
import { Socket } from "node:net";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import { fetchAuditPage, fetchAuditResource, MAX_PAGE_HTML_BYTES, SeoFetchError } from "./seo-audit.fetch.js";

const publicAddress = { address: "93.184.216.34", family: 4 };

function response(statusCode: number, headers: Record<string, string>, body: string | Buffer = "") {
  const message = new IncomingMessage(new Socket());
  message.statusCode = statusCode;
  message.headers = headers;
  message.headersDistinct = Object.fromEntries(Object.entries(headers).map(([key, value]) => [key, [value]]));
  message.push(typeof body === "string" ? Buffer.from(body) : body);
  message.push(null);
  return message;
}

test("rejects a non-public DNS result before making a request", async () => {
  await assert.rejects(
    fetchAuditPage("https://site.example/", [], {
      lookupHost: async () => [publicAddress, { address: "::1", family: 6 }],
      requestPage: async () => assert.fail("a blocked hostname must not be contacted"),
    }),
    (error) => error instanceof SeoFetchError && error.statusCode === 400,
  );
});

test("does not follow a site audit redirect to another public origin", async () => {
  const contacted: string[] = [];
  await assert.rejects(
    fetchAuditResource("https://site.example/sitemap.xml", {
      kind: "sitemap", allowedHosts: [], origin: "https://site.example",
    }, {
      lookupHost: async () => [publicAddress],
      requestPage: async (url) => {
        contacted.push(url.origin);
        return response(302, { location: "https://outside.example/sitemap.xml" });
      },
    }),
    (error) => error instanceof SeoFetchError && error.message.includes("outside the audited site"),
  );
  assert.deepEqual(contacted, ["https://site.example"]);
});

test("reads gzip sitemaps with a bounded decompressed response", async () => {
  const xml = "<urlset/>";
  const get = (body: string) => fetchAuditResource("https://site.example/sitemap.xml.gz", {
    kind: "sitemap", allowedHosts: [],
  }, {
    lookupHost: async () => [publicAddress],
    requestPage: async () => response(200, { "content-type": "application/gzip" }, gzipSync(body)),
  });
  assert.equal((await get(xml)).body, xml);
  await assert.rejects(get("x".repeat(512 * 1024 + 1)), /512 KB audit limit/);
});

test("accepts same-origin JavaScript and rejects redirected render assets", async () => {
  const settings = { kind: "asset", allowedHosts: [] as string[], origin: "https://site.example" } as const;
  const asset = await fetchAuditResource("https://site.example/app.js", settings, {
    lookupHost: async () => [publicAddress],
    requestPage: async () => response(200, { "content-type": "application/javascript; charset=utf-8" }, "document.title = 'Rendered';"),
  });
  assert.equal(asset.contentType, "application/javascript");
  assert.match(asset.body, /Rendered/);

  let calls = 0;
  await assert.rejects(fetchAuditResource("https://site.example/app.js", settings, {
    lookupHost: async () => [publicAddress],
    requestPage: async () => {
      calls++;
      return response(302, { location: "/other.js" });
    },
  }), /Redirected render assets/);
  assert.equal(calls, 1);
});

test("validates every redirect before connecting and rejects private destinations", async () => {
  const contacted: string[] = [];
  await assert.rejects(
    fetchAuditPage("https://site.example/", [], {
      lookupHost: async () => [publicAddress],
      requestPage: async (url, target) => {
        assert.deepEqual(target, publicAddress);
        contacted.push(url.hostname);
        return response(302, { location: "http://127.0.0.1/" });
      },
    }),
    (error) => error instanceof SeoFetchError && error.statusCode === 400,
  );
  assert.deepEqual(contacted, ["site.example"]);
});

test("returns HTML and HTTP evidence after an allowed redirect", async () => {
  const page = await fetchAuditPage("https://site.example/#old", ["site.example"], {
    lookupHost: async () => [publicAddress],
    requestPage: async (url) => url.pathname === "/"
      ? response(301, { location: "/shop" })
      : response(200, { "content-type": "text/html; charset=UTF-8", "x-robots-tag": "noindex" }, "<title>Groceries</title>"),
  });
  assert.equal(page.requestedUrl, "https://site.example/");
  assert.equal(page.finalUrl, "https://site.example/shop");
  assert.equal(page.html, "<title>Groceries</title>");
  assert.deepEqual(page.robotsHeaders, ["noindex"]);
});

test("audits HTML above the previous 512 KB limit", async () => {
  const html = `<title>Large page</title><body>${"x".repeat(900 * 1024)}</body>`;
  const page = await fetchAuditPage("https://site.example/", [], {
    lookupHost: async () => [publicAddress],
    requestPage: async () => response(200, { "content-type": "text/html" }, html),
  });
  assert.equal(page.html, html);
});

test("enforces the HTML limit even when the site omits Content-Length", async () => {
  await assert.rejects(
    fetchAuditPage("https://site.example/", [], {
      lookupHost: async () => [publicAddress],
      requestPage: async () => response(200, { "content-type": "text/html" }, " ".repeat(MAX_PAGE_HTML_BYTES + 1)),
    }),
    (error) => error instanceof SeoFetchError && error.statusCode === 422 && error.message.includes("2 MiB SEO audit limit"),
  );
});

test("decodes compressed HTML while applying the limit to decompressed bytes", async () => {
  const get = (html: string) => fetchAuditPage("https://site.example/", [], {
    lookupHost: async () => [publicAddress],
    requestPage: async () => response(200, { "content-type": "text/html", "content-encoding": "gzip" }, gzipSync(html)),
  });
  const html = `<title>Compressed</title>${"x".repeat(600 * 1024)}`;
  assert.equal((await get(html)).html, html);
  await assert.rejects(get("x".repeat(MAX_PAGE_HTML_BYTES + 1)), /2 MiB SEO audit limit/);
});

test("keeps the 512 KB limit for non-HTML resources", async () => {
  await assert.rejects(fetchAuditResource("https://site.example/app.js", {
    kind: "asset", allowedHosts: [], origin: "https://site.example",
  }, {
    lookupHost: async () => [publicAddress],
    requestPage: async () => response(200, { "content-type": "application/javascript" }, "x".repeat(512 * 1024 + 1)),
  }), /512 KB audit limit/);
});
