import assert from "node:assert/strict";
import { test } from "node:test";
import { checkProjectSeo } from "./code-workspace.seo.js";

test("accepts metadata from the saved HTML and clears findings after an edit", () => {
  const before = checkProjectSeo("<title>Vite + React</title>");
  assert.match(before[0].issue ?? "", /placeholder/);
  assert.ok(before.every((check) => check.issue && check.path === "index.html"));

  const after = checkProjectSeo(`<!doctype html><html><head>
    <TITLE>Colab &amp; Co.</TITLE>
    <meta content='Tools for your team > a shared workspace' NAME=description>
    <meta property="og:title" content="Colab &amp; Co.">
    <meta content="Tools for your team" property="og:description">
  </head><body></body></html>`);
  assert.deepEqual(after.map(({ issue }) => issue), [null, null, null, null]);
});

test("does not count metadata quoted in scripts, templates, comments, or the body", () => {
  const checks = checkProjectSeo(`<html><head>
    <!-- <title>Commented out</title> -->
    <script>const tag = '<meta name="description" content="From a script">';</script>
    <template><meta property="og:title" content="From a template"></template>
  </head><body><meta property="og:description" content="From the body"></body></html>`);

  assert.equal(checks.length, 4);
  assert.ok(checks.every((check) => check.issue?.includes("missing or empty")));
});

test("reports a single actionable finding when the entry file is missing", () => {
  const checks = checkProjectSeo(undefined);
  assert.equal(checks.length, 1);
  assert.equal(checks[0].path, "index.html");
  assert.match(checks[0].issue ?? "", /No saved index\.html/);
});
