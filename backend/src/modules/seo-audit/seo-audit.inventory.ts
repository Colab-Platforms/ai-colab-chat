import { defaultTreeAdapter as tree, parse, type DefaultTreeAdapterTypes } from "parse5";
import type { SeoAuditFinding } from "./seo-audit.service.js";

type Node = DefaultTreeAdapterTypes.Node;
type Element = DefaultTreeAdapterTypes.Element;
const boilerplate = new Set(["head", "script", "style", "noscript", "template", "svg", "nav", "footer", "form"]);

export interface SeoPageInventory {
  titleLength: number | null;
  descriptionLength: number | null;
  h1Count: number;
  headings: string[];
  approximateWords: number;
  imageCount: number;
  missingAltCount: number;
  missingAltExamples: string[];
  structuredData: string[];
  invalidJsonLd: number;
  hasScripts: boolean;
}

function text(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

function attribute(element: Element, name: string) {
  return element.attrs.find((attr) => attr.name === name)?.value;
}

function textOf(element: Element) {
  const pending: Node[] = [...element.childNodes].reverse();
  let value = "";
  while (pending.length) {
    const node = pending.pop()!;
    if (tree.isTextNode(node)) value += node.value;
    if ("childNodes" in node) {
      for (let index = node.childNodes.length - 1; index >= 0; index--) pending.push(node.childNodes[index]);
    }
  }
  return text(value);
}

export function inspectPageHtml(html: string) {
  const document = parse(html);
  const root = document.childNodes.find((node): node is Element => tree.isElementNode(node) && node.tagName === "html")!;
  const head = root.childNodes.find((node): node is Element => tree.isElementNode(node) && node.tagName === "head")!;
  const headElements = head.childNodes.filter(tree.isElementNode);
  const title = headElements.find(({ tagName }) => tagName === "title");
  const description = headElements.find((node) => node.tagName === "meta" && attribute(node, "name")?.trim().toLowerCase() === "description");
  const types = new Set<string>();
  const inventory: SeoPageInventory = {
    titleLength: title ? Array.from(textOf(title)).length : null,
    descriptionLength: description ? Array.from(text(attribute(description, "content") ?? "")).length : null,
    h1Count: 0, headings: [], approximateWords: 0, imageCount: 0, missingAltCount: 0,
    missingAltExamples: [], structuredData: [], invalidJsonLd: 0, hasScripts: false,
  };
  const pending = [{ node: root as Node, includeText: true }];
  while (pending.length) {
    const { node, includeText } = pending.pop()!;
    let visibleText = includeText;
    if (tree.isTextNode(node) && includeText) {
      inventory.approximateWords += node.value.match(/[\p{L}\p{N}]+/gu)?.length ?? 0;
    }
    if (tree.isElementNode(node)) {
      if (node.tagName === "script") {
        const type = attribute(node, "type")?.trim().toLowerCase().split(";")[0];
        if (type === "application/ld+json") {
          try {
            // Parse the raw JSON text so spaces inside string values remain intact.
            const data: unknown = JSON.parse(node.childNodes.filter(tree.isTextNode).map(({ value }) => value).join(""));
            if (!data || typeof data !== "object") throw new Error("Expected a JSON-LD object or array");
            types.add("JSON-LD");
          } catch {
            inventory.invalidJsonLd++;
          }
        } else if (!type || type === "module" || /(?:java|ecma)script$/.test(type)) {
          inventory.hasScripts = true;
        }
      }
      if (attribute(node, "itemscope") !== undefined) types.add("Microdata");
      if (attribute(node, "typeof")) types.add("RDFa");
      visibleText = includeText && !boilerplate.has(node.tagName)
        && attribute(node, "hidden") === undefined && attribute(node, "aria-hidden")?.toLowerCase() !== "true";
      if (visibleText && node.tagName === "h1") {
        inventory.h1Count++;
        if (inventory.headings.length < 5) inventory.headings.push(textOf(node).slice(0, 180));
      }
      if (node.tagName === "img") {
        inventory.imageCount++;
        if (attribute(node, "alt") === undefined) {
          inventory.missingAltCount++;
          if (inventory.missingAltExamples.length < 5) {
            inventory.missingAltExamples.push((attribute(node, "src") || attribute(node, "srcset") || "Image without a source").slice(0, 220));
          }
        }
      }
    }
    if ("childNodes" in node) {
      for (let index = node.childNodes.length - 1; index >= 0; index--) {
        pending.push({ node: node.childNodes[index], includeText: visibleText });
      }
    }
  }
  inventory.structuredData = [...types];

  const findings: SeoAuditFinding[] = [];
  const issue = (id: string, label: string, evidence: string, guidance: string) => {
    findings.push({ id, label, evidence, issue: guidance, status: "issue" });
  };
  // These thresholds are editorial prompts, not search engine limits.
  if (inventory.titleLength !== null && inventory.titleLength > 70) {
    issue("long-title", "Title length", `${inventory.titleLength} characters`, "Review the title for repetition and move the most useful wording earlier.");
  }
  if (inventory.descriptionLength !== null && inventory.descriptionLength > 170) {
    issue("long-description", "Description length", `${inventory.descriptionLength} characters`, "Consider a shorter description that leads with the main offer.");
  }
  if (inventory.h1Count === 0 || inventory.headings.length > 0 && inventory.headings.every((heading) => !heading)) {
    issue("missing-h1", "Main heading", `${inventory.h1Count} H1 elements with no observed heading text`, "Give this page a clear, descriptive main heading.");
  }
  if (inventory.missingAltCount) {
    issue("missing-alt", "Image alt attributes", `${inventory.missingAltCount} images missing alt${inventory.missingAltExamples.length ? ` · ${inventory.missingAltExamples.join(", ")}` : ""}`,
      "Describe informative images using alt text and use an empty alt attribute for purely decorative images.");
  }
  if (inventory.invalidJsonLd) {
    issue("invalid-jsonld", "JSON-LD format", `${inventory.invalidJsonLd} unreadable JSON-LD blocks`, "Fix the JSON syntax or supply a valid JSON-LD object or array.");
  }
  return { inventory, findings };
}
