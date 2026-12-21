import { createHash } from "node:crypto";
import { defaultTreeAdapter, parse, type DefaultTreeAdapterTypes } from "parse5";

type Element = DefaultTreeAdapterTypes.Element;

interface SeoCheck {
  id: string;
  label: string;
  path: "index.html";
  issue: string | null;
}

const rules = [
  { id: "title", label: "Page title", suggestion: "Add a title in the document head that names the page or business." },
  { id: "description", label: "Meta description", attribute: "name", key: "description", suggestion: "Add a short summary of what the page offers." },
  { id: "og-title", label: "Social preview title", attribute: "property", key: "og:title", suggestion: "Set og:title in the document head to the title you want when the page is shared." },
  { id: "og-description", label: "Social preview description", attribute: "property", key: "og:description", suggestion: "Set og:description in the document head to a short summary for link previews." },
] as const;

export const seoRuleIds = rules.map((rule) => rule.id);
export const MAX_SEO_VALUE_LENGTH = 300;
export type SeoChange = { id: string; after: string };

const placeholder = /\blorem ipsum\b|^(?:vite(?:\s*\+\s*(?:react|vue)(?:\s*\+\s*ts)?)?|react app|untitled(?: document)?|your (?:site|website|page) (?:title|description)(?: here)?|your (?:title|description) here|title here|description here|todo|tbd)$/i;

function firstElement(parent: DefaultTreeAdapterTypes.ParentNode, tag: string) {
  return parent.childNodes.find((node): node is Element =>
    defaultTreeAdapter.isElementNode(node) && node.tagName === tag,
  );
}

function attribute(element: Element, name: string) {
  return element.attrs.find((attr) => attr.name === name)?.value;
}

function readMetadata(html: string, sourceCodeLocationInfo = false) {
  const document = parse(html, { sourceCodeLocationInfo });
  // HTML parsing provides these elements even when their tags are omitted.
  const root = firstElement(document, "html")!;
  const head = firstElement(root, "head")!;
  const title = firstElement(head, "title");
  const meta = head.childNodes.filter((node): node is Element =>
    defaultTreeAdapter.isElementNode(node) && node.tagName === "meta",
  );

  const fields = rules.map((rule) => {
    const element = "attribute" in rule
      ? meta.find((tag) => attribute(tag, rule.attribute)?.trim().toLowerCase() === rule.key)
      : title;
    const raw = element && (element === title
      ? title.childNodes.filter(defaultTreeAdapter.isTextNode).map((node) => node.value).join("")
      : attribute(element, "content"));
    const value = raw?.trim().replace(/\s+/g, " ") ?? "";
    const problem = !value ? "is missing or empty" : placeholder.test(value) ? "contains placeholder text" : null;
    return { rule, element, value, issue: problem && `${rule.label} ${problem}. ${rule.suggestion}` };
  });

  const at = head.sourceCodeLocation?.endTag?.startOffset
    ?? firstElement(root, "body")?.sourceCodeLocation?.startOffset
    ?? head.childNodes.at(-1)?.sourceCodeLocation?.endOffset
    ?? head.sourceCodeLocation?.startTag?.endOffset
    ?? root.sourceCodeLocation?.startTag?.endOffset
    ?? document.childNodes.find(defaultTreeAdapter.isDocumentTypeNode)?.sourceCodeLocation?.endOffset
    ?? 0;
  return { fields, at };
}

export function checkProjectSeo(html: string | undefined): SeoCheck[] {
  if (html === undefined) {
    return [{
      id: "html-entry",
      label: "HTML entry file",
      path: "index.html",
      issue: "No saved index.html was found at the project root. Add the entry file or check the project's layout.",
    }];
  }
  return readMetadata(html).fields.map(({ rule, issue }) => ({
    id: rule.id, label: rule.label, path: "index.html", issue,
  }));
}

export function seoRevision(html: string): string {
  return createHash("sha256").update(html).digest("hex");
}

export function seoMetadata(html: string) {
  return readMetadata(html).fields.map(({ rule, value, issue }) => ({
    id: rule.id, label: rule.label, value: value.slice(0, MAX_SEO_VALUE_LENGTH), issue,
  }));
}

export function normalizeSeoValue(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim().replace(/\s+/g, " ");
  return text && text.length <= MAX_SEO_VALUE_LENGTH && !placeholder.test(text) ? text : null;
}

function escapeHtml(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

/** Construct edits from parser offsets so site code outside the selected fields stays byte-for-byte intact. */
export function applySeoChanges(html: string, changes: SeoChange[]): string | null {
  const { fields, at } = readMetadata(html, true);
  const edits: Array<{ start: number; end: number; text: string }> = [];
  const insertions: string[] = [];
  const newline = html.includes("\r\n") ? "\r\n" : "\n";

  for (const change of changes) {
    const field = fields.find(({ rule }) => rule.id === change.id);
    const value = normalizeSeoValue(change.after);
    if (!field?.issue || !value) return null;
    const { rule, element } = field;
    const escaped = escapeHtml(value);
    const location = element?.sourceCodeLocation;
    if (!element) {
      insertions.push("attribute" in rule
        ? `<meta ${rule.attribute}="${rule.key}" content="${escaped}">`
        : `<title>${escaped}</title>`);
    } else if (!("attribute" in rule)) {
      if (!location?.startTag || !location.endTag) return null;
      edits.push({ start: location.startTag.endOffset, end: location.endTag.startOffset, text: escaped });
    } else {
      const content = location?.attrs?.content;
      if (content) {
        edits.push({ start: content.startOffset, end: content.endOffset, text: `content="${escaped}"` });
      } else if (location?.startTag) {
        const close = location.startTag.endOffset;
        const offset = close - (html[close - 2] === "/" ? 2 : 1);
        edits.push({ start: offset, end: offset, text: ` content="${escaped}"` });
      } else {
        return null;
      }
    }
  }

  if (insertions.length) {
    edits.push({ start: at, end: at, text: `${newline}  ${insertions.join(`${newline}  `)}${newline}` });
  }
  let result = html;
  for (const { start, end, text } of edits.sort((a, b) => b.start - a.start)) {
    result = result.slice(0, start) + text + result.slice(end);
  }

  const checks = checkProjectSeo(result);
  return changes.every(({ id }) => checks.some((check) => check.id === id && !check.issue)) ? result : null;
}
