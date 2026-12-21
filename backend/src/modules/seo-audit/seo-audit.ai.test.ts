import assert from "node:assert/strict";
import { test } from "node:test";
import { parseSeoAnalysis } from "./seo-audit.ai.js";
import { auditHtml } from "./seo-audit.service.js";

test("preserves AI priorities only for distinct issues that the audit verified", () => {
  const { findings } = auditHtml("<title>FreshCart</title>");
  const recommendation = { reason: "Helps customers understand the page.", action: "Describe the products and delivery options." };
  const result = parseSeoAnalysis({
    overview: "  A grocery page.  ",
    recommendations: [
      { findingId: "title", ...recommendation },
      { findingId: "speed", ...recommendation },
      { findingId: "og-description", ...recommendation },
      { findingId: "description", ...recommendation },
      { findingId: "og-description", ...recommendation },
      { findingId: "canonical", reason: "", action: "Add the preferred URL." },
    ],
  }, findings);
  assert.equal(result?.overview, "A grocery page.");
  assert.deepEqual(result?.recommendations.map(({ findingId }) => findingId), ["og-description", "description"]);
  assert.equal(parseSeoAnalysis({ overview: "", recommendations: [] }, findings), null);
});

test("preserves a direct answer to the initial agent question", () => {
  const data = parseSeoAnalysis({ answer: "This site sells groceries.\n\nStart with its homepage metadata." }, []);
  assert.equal(data?.answer, "This site sells groceries.\n\nStart with its homepage metadata.");
});
