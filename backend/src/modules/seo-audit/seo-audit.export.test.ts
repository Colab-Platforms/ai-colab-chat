import assert from "node:assert/strict";
import { test } from "node:test";
import { validateDocumentSpec } from "../document/document.validators.js";
import { buildSeoReportSpec, renderSeoReport, type SavedSeoReport } from "./seo-audit.export.js";

const url = "https://example.com/";
const dated = new Date("2026-01-02T09:15:00Z");
const finding = { id: "description", label: "Meta description", status: "issue", evidence: null, issue: "Missing description" } as const;
const pass = { id: "title", label: "Page title", status: "pass", evidence: "Example", issue: null } as const;
const alt = { id: "missing-alt", label: "Image alt attributes", status: "issue", evidence: "One image missing alt", issue: "Add alt text" } as const;
const report: SavedSeoReport = {
  requestedUrl: url, finalUrl: url, maxPages: 15, limit: "pages",
  discovery: { sitemapsRead: 0, sitemapPages: 0, linkedPages: 1 },
  pages: [
    { requestedUrl: url, finalUrl: url, source: "submitted", statusCode: 200, findings: [finding, pass] },
    { requestedUrl: `${url}about`, finalUrl: `${url}about`, source: "link", statusCode: 200, findings: [finding, pass, alt] },
  ],
  skipped: [{ url: `${url}contact`, reason: "Page returned HTTP 404" }],
  ai: {
    overview: "Two pages were checked.",
    recommendations: [
      { findingId: "2:description", reason: "Summarize the about page.", action: "Add an about page description." },
      { findingId: "2:missing-alt", reason: "Describe the photo.", action: "Add alt text to the team photo." },
      { findingId: "1:unverified", reason: "Unverified issue", action: "Do not export this suggestion." },
    ],
  },
};

test("scores only core checks and groups repeat issues in a short summary", () => {
  const spec = buildSeoReportSpec(report, dated);
  assert.ifError(validateDocumentSpec(spec).error);
  const serialized = JSON.stringify(spec);
  assert.match(serialized, /2026-01-02/);
  assert.match(serialized, /2 pages checked · 1 skipped · Page limit reached/);
  assert.match(serialized, /Colab audit score · 50\/100/);
  assert.match(serialized, /2 of 4 core checks passed · Needs review: 2/);
  assert.match(serialized, /Missing meta descriptions\*\* \(2 pages\)/);
  assert.match(serialized, /Images missing alt text\*\* \(\/about\).*Add alt text to the team photo/);
  assert.doesNotMatch(serialized, /Add an about page description/);
  assert.doesNotMatch(serialized, /Do not export this suggestion/);
  assert.doesNotMatch(serialized, /Page returned HTTP 404/);
});

test("leaves the score unavailable when no core checks completed", () => {
  const spec = buildSeoReportSpec({ ...report, pages: [] }, dated);
  assert.match(JSON.stringify(spec), /Score unavailable/);
  assert.ok(spec.blocks.every(({ type }) => type !== "code"));
});

test("returns a downloadable Word file when the saved audit has no AI analysis", async () => {
  const file = await renderSeoReport({ ...report, ai: null }, dated, "docx");
  assert.equal(file.filename, "seo-audit-example.com-2026-01-02.docx");
  assert.match(file.mimeType, /wordprocessingml\.document$/);
  assert.equal(file.bytes.subarray(0, 2).toString(), "PK");
});
