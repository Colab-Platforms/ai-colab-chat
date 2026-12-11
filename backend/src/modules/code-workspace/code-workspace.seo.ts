import { defaultTreeAdapter, parse, type DefaultTreeAdapterTypes } from "parse5";

type Element = DefaultTreeAdapterTypes.Element;

interface SeoCheck {
  id: string;
  label: string;
  path: "index.html";
  issue: string | null;
}

const placeholder = /\blorem ipsum\b|^(?:vite(?:\s*\+\s*(?:react|vue)(?:\s*\+\s*ts)?)?|react app|untitled(?: document)?|your (?:site|website|page) (?:title|description)(?: here)?|your (?:title|description) here|title here|description here|todo|tbd)$/i;

function firstElement(parent: DefaultTreeAdapterTypes.ParentNode, tag: string) {
  return parent.childNodes.find((node): node is Element =>
    defaultTreeAdapter.isElementNode(node) && node.tagName === tag,
  );
}

function attribute(element: Element, name: string) {
  return element.attrs.find((attr) => attr.name === name)?.value;
}

function checkValue(
  id: string,
  label: string,
  value: string | undefined,
  suggestion: string,
): SeoCheck {
  const text = value?.trim().replace(/\s+/g, " ");
  const problem = !text ? "is missing or empty" : placeholder.test(text) ? "contains placeholder text" : null;
  return { id, label, path: "index.html", issue: problem && `${label} ${problem}. ${suggestion}` };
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

  const document = parse(html);
  // The HTML parser always provides html and head elements, even if omitted in source.
  const head = firstElement(firstElement(document, "html")!, "head")!;
  const title = firstElement(head, "title")?.childNodes
    .filter(defaultTreeAdapter.isTextNode)
    .map((node) => node.value)
    .join("");

  const meta = head.childNodes.filter((node): node is Element =>
    defaultTreeAdapter.isElementNode(node) && node.tagName === "meta",
  );
  const metaContent = (name: "name" | "property", key: string) => {
    const tag = meta.find((element) => attribute(element, name)?.trim().toLowerCase() === key);
    return tag && attribute(tag, "content");
  };

  return [
    checkValue("title", "Page title", title, "Add a title in the document head that names the page or business."),
    checkValue("description", "Meta description", metaContent("name", "description"), "Add a short summary of what the page offers."),
    checkValue("og-title", "Social preview title", metaContent("property", "og:title"), "Set og:title in the document head to the title you want when the page is shared."),
    checkValue("og-description", "Social preview description", metaContent("property", "og:description"), "Set og:description in the document head to a short summary for link previews."),
  ];
}
