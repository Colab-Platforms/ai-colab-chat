import assert from "node:assert/strict";
import { test } from "node:test";
import { buildMetadataPatch, validateSeoSourcePath } from "./seo-audit.github-metadata.js";

const path = "src/app/about/page.tsx";

test("edits exactly the selected metadata value and escapes the replacement", () => {
  const source = 'export const metadata: Metadata = { title: "Before", description: "Original" };\nexport default function Page() { return <main>About</main>; }';
  const patch = buildMetadataPatch(source, path, "description", 'A "clear" summary');
  assert.equal(patch.before, "Original");
  assert.equal(patch.removed, 'description: "Original"');
  assert.equal(patch.added, 'description: ' + JSON.stringify('A "clear" summary'));
  assert.equal(patch.content, source.replace('"Original"', JSON.stringify('A "clear" summary')));
  assert.equal(patch.line, 1);
});

test("adds missing Open Graph metadata and preserves adjacent properties", () => {
  const source = 'export const metadata = { /* title */ title: "Before", };';
  const patch = buildMetadataPatch(source, path, "og-title", "Share title");
  assert.equal(patch.before, null);
  assert.match(patch.content, /openGraph: \{ title: "Share title" \},\s*\/\* title \*\/ title: "Before"/);
  assert.equal(buildMetadataPatch(patch.content, path, "og-title", "Updated").before, "Share title");
});

test("rejects dynamic metadata, spreads and unchanged edits", () => {
  assert.throws(() => buildMetadataPatch('export const metadata = { ...defaults, title: "Before" };', path, "title", "After"), /static exported metadata/);
  assert.throws(() => buildMetadataPatch("export const metadata = getMetadata();", path, "title", "After"), /static exported metadata/);
  assert.throws(() => buildMetadataPatch('export const metadata = { title: "Same" };', path, "title", "Same"), /already contains/);
});

test("matches the source folder to the URL and rejects traversal", () => {
  assert.doesNotThrow(() => validateSeoSourcePath("https://example.com/about/", path));
  assert.doesNotThrow(() => validateSeoSourcePath("https://example.com/", "apps/web/app/page.tsx"));
  assert.throws(() => validateSeoSourcePath("https://example.com/about", "app/contact/page.tsx"), /matches the audited URL/);
  assert.throws(() => validateSeoSourcePath("https://example.com/about", "../app/about/page.tsx"), /matches the audited URL/);
});
