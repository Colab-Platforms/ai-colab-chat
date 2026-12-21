import assert from "node:assert/strict";
import { test } from "node:test";
import { auditHtml } from "./seo-audit.service.js";

test("reports the observed value, missing metadata, and placeholder text", () => {
  const { findings } = auditHtml(`
    <title>FreshCart</title>
    <meta property="og:title" content="Untitled">
  `);

  assert.deepEqual(
    findings.slice(0, 4).map(({ id, status, evidence }) => ({ id, status, evidence })),
    [
      { id: "title", status: "pass", evidence: "FreshCart" },
      { id: "description", status: "issue", evidence: null },
      { id: "og-title", status: "issue", evidence: "Untitled" },
      { id: "og-description", status: "issue", evidence: null },
    ],
  );
  assert.equal(findings.find(({ id }) => id === "title")?.issue, null);
  assert.match(findings.find(({ id }) => id === "description")?.issue ?? "", /missing or empty/);
  assert.match(findings.find(({ id }) => id === "og-title")?.issue ?? "", /placeholder text/);
});

test("checks canonical links and indexing directives from HTML and response headers", () => {
  const html = `<head><link rel="canonical" href="https://example.com/shop"></head>
    <body><meta name="robots" content="noindex, follow"></body>`;
  const { findings } = auditHtml(html, ["otherbot: noindex"]);
  assert.equal(findings.find(({ id }) => id === "canonical")?.status, "pass");
  assert.equal(findings.find(({ id }) => id === "noindex")?.evidence, "noindex, follow");
  assert.equal(auditHtml("", ["googlebot: noindex"]).findings.at(-1)?.evidence, "X-Robots-Tag: googlebot: noindex");
  assert.equal(auditHtml("", ["otherbot: noindex"]).findings.at(-1)?.status, "pass");
  assert.equal(auditHtml('<link rel="canonical" href="/shop">').findings.find(({ id }) => id === "canonical")?.status, "issue");
});

test("prepares a bounded excerpt while excluding scripts and marked hidden content", () => {
  const { pageContext } = auditHtml(`
    <title>FreshCart</title>
    <main><h1>Fresh <strong>groceries</strong></h1><p>Delivered to your door.</p>
    <script>const hidden = "script text";</script><div hidden>Hidden product</div>
    <p>${"x".repeat(1_500)}</p></main>
  `);
  assert.equal(pageContext.heading, "Fresh groceries");
  assert.match(pageContext.excerpt, /^Fresh groceries Delivered to your door\./);
  assert.doesNotMatch(pageContext.excerpt, /script text|Hidden product/);
  assert.equal(pageContext.excerpt.length, 1_200);
});
