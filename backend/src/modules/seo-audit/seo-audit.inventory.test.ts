import assert from "node:assert/strict";
import { test } from "node:test";
import { inspectPageHtml } from "./seo-audit.inventory.js";

test("records lengths, visible headings, missing alt attributes, and structured data evidence", () => {
  const { inventory, findings } = inspectPageHtml(`
    <title>${"x".repeat(79)}</title><meta name="description" content="Shop &amp; save">
    <script type="application/ld+json">{"@type":"Store"}</script>
    <script type="application/ld+json">{ invalid }</script>
    <main><h1>Fresh <em>groceries</em></h1><p>Order today.</p>
    <img src="/produce.png"><img src="/decoration.png" alt="">
    <div hidden><h1>Invisible heading</h1></div></main>
  `);
  assert.equal(inventory.titleLength, 79);
  assert.equal(inventory.descriptionLength, 11);
  assert.deepEqual(inventory.headings, ["Fresh groceries"]);
  assert.equal(inventory.approximateWords, 4);
  assert.equal(inventory.imageCount, 2);
  assert.equal(inventory.missingAltCount, 1);
  assert.deepEqual(inventory.structuredData, ["JSON-LD"]);
  assert.deepEqual(findings.map(({ id }) => id), ["long-title", "missing-alt", "invalid-jsonld"]);
  assert.equal(findings[0].evidence, "79 characters");
});
