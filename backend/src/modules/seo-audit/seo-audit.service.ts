import { defaultTreeAdapter, parse, type DefaultTreeAdapterTypes } from "parse5";
import { seoMetadata } from "../code-workspace/code-workspace.seo.js";

export interface SeoAuditFinding {
  id: string;
  label: string;
  status: "pass" | "issue";
  evidence: string | null;
  issue: string | null;
}

export interface SeoAuditResult {
  findings: SeoAuditFinding[];
}

export interface SeoAuditReport extends SeoAuditResult {
  requestedUrl: string;
  finalUrl: string;
  statusCode: number;
}

export interface SeoAuditPageContext {
  heading: string;
  excerpt: string;
}

type Element = DefaultTreeAdapterTypes.Element;
const skippedTextElements = new Set(["script", "style", "noscript", "template", "svg", "form", "nav", "footer"]);

function childElements(parent: DefaultTreeAdapterTypes.ParentNode): Element[] {
  return parent.childNodes.filter(defaultTreeAdapter.isElementNode);
}

function attr(element: Element, name: string) {
  return element.attrs.find((attribute) => attribute.name === name)?.value.trim() || "";
}

function extractPageContext(body: Element): SeoAuditPageContext {
  const pending = [{ node: body as DefaultTreeAdapterTypes.ChildNode, inHeading: false }];
  let heading = "";
  let foundHeading = false;
  let excerpt = "";
  while (pending.length && excerpt.length < 1_200) {
    const { node, inHeading } = pending.pop()!;
    if (defaultTreeAdapter.isTextNode(node)) {
      const text = node.value.replace(/\s+/g, " ").trim();
      if (text) {
        excerpt = `${excerpt} ${text}`.trim().slice(0, 1_200);
        if (inHeading) heading = `${heading} ${text}`.trim().slice(0, 200);
      }
    } else if (defaultTreeAdapter.isElementNode(node)) {
      if (skippedTextElements.has(node.tagName) || node.attrs.some(({ name }) => name === "hidden")
        || attr(node, "aria-hidden").toLowerCase() === "true") continue;
      const firstHeading = node.tagName === "h1" && !foundHeading;
      if (firstHeading) foundHeading = true;
      for (let index = node.childNodes.length - 1; index >= 0; index--) {
        pending.push({ node: node.childNodes[index], inHeading: inHeading || firstHeading });
      }
    }
  }
  return { heading, excerpt };
}

function hasNoindex(value: string) {
  return /(?:^|[\s,;])(?:noindex|none)(?:$|[\s,;])/i.test(value);
}

function headerBlocksIndexing(header: string) {
  let crawler = "";
  return header.split(",").some((part) => {
    const scoped = part.trim().match(/^([\w-]+)\s*:\s*(.*)$/);
    if (scoped) {
      const name = scoped[1].toLowerCase();
      if (["max-snippet", "max-image-preview", "max-video-preview", "unavailable_after"].includes(name)) return false;
      crawler = name;
      part = scoped[2];
    }
    return (!crawler || crawler === "googlebot") && hasNoindex(part);
  });
}

function validCanonical(value: string) {
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") && !url.hash && !url.username && !url.password;
  } catch {
    return false;
  }
}

/** Analyze HTML text that the caller already has. */
export function auditHtml(html: string, robotsHeaders: string[] = []): SeoAuditResult & { pageContext: SeoAuditPageContext } {
  const findings: SeoAuditFinding[] = seoMetadata(html).map(({ id, label, value, issue }) => ({
    id,
    label,
    status: issue === null ? "pass" : "issue",
    evidence: value || null,
    issue,
  }));

  const root = childElements(parse(html)).find(({ tagName }) => tagName === "html")!;
  const [head, body] = childElements(root);
  const headElements = childElements(head);
  const canonicals = headElements
    .filter((element) => element.tagName === "link" && attr(element, "rel").toLowerCase().split(/\s+/).includes("canonical"))
    .map((element) => attr(element, "href"));
  let canonicalIssue: string | null = null;
  if (!canonicals.length) canonicalIssue = "No canonical link was found. Declare the preferred URL if this page can be reached at multiple URLs.";
  else if (canonicals.length > 1) canonicalIssue = "More than one canonical link was found. Keep one preferred URL.";
  else if (!validCanonical(canonicals[0])) canonicalIssue = "Use a full HTTP or HTTPS canonical URL without a fragment.";

  const pending = [...headElements, ...childElements(body)];
  let robotsEvidence = "";
  while (pending.length && !robotsEvidence) {
    const element = pending.pop()!;
    if (element.tagName === "meta" && ["robots", "googlebot"].includes(attr(element, "name").toLowerCase())) {
      const content = attr(element, "content");
      if (hasNoindex(content)) robotsEvidence = content;
    }
    for (const child of childElements(element)) pending.push(child);
  }
  const robotsHeader = robotsHeaders.find(headerBlocksIndexing);
  if (robotsHeader) robotsEvidence = `X-Robots-Tag: ${robotsHeader}`;

  findings.push(
    {
      id: "canonical", label: "Canonical URL", status: canonicalIssue ? "issue" : "pass",
      evidence: canonicals.join(", ").slice(0, 500) || null, issue: canonicalIssue,
    },
    {
      id: "noindex", label: "Indexing directives", status: robotsEvidence ? "issue" : "pass",
      evidence: robotsEvidence.slice(0, 500) || "No noindex directive found for search engines or Googlebot.",
      issue: robotsEvidence ? "This page declares noindex. Remove it only if the page should appear in search results." : null,
    },
  );

  return { findings, pageContext: extractPageContext(body) };
}
