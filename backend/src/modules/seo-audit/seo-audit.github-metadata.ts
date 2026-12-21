import ts from "typescript";
import { ApiError } from "@/utils/ApiError.js";

export const metadataFields = {
  title: ["title"],
  description: ["description"],
  "og-title": ["openGraph", "title"],
  "og-description": ["openGraph", "description"],
} as const;

export type MetadataField = keyof typeof metadataFields;

export function validateSeoSourcePath(url: string, path: string) {
  const route = new URL(url).pathname.split("/").filter(Boolean);
  const folder = ["app", ...route].join("/");
  const dir = path.slice(0, path.lastIndexOf("/"));
  if (!/^[\w.-]+(?:\/[\w.-]+)*\/page\.(?:tsx|ts|jsx|js)$/.test(path)
    || path.split("/").some((part) => part === "." || part === ".." || part.startsWith("."))
    || (dir !== folder && !dir.endsWith(`/${folder}`))) {
    throw new ApiError("Choose a Next.js App Router page file that matches the audited URL path.", 400);
  }
}

function unsupported(): never {
  throw new ApiError("This page needs a static exported metadata object with simple title, description, or Open Graph values.", 422);
}

function namedProperty(object: ts.ObjectLiteralExpression, key: string) {
  const matches = object.properties.filter((property) => {
    const name = property.name;
    if (!name || (!ts.isIdentifier(name) && !ts.isStringLiteral(name))) unsupported();
    return name.text === key;
  });
  if (matches.length > 1) unsupported();
  const match = matches[0];
  if (match && !ts.isPropertyAssignment(match)) unsupported();
  return match;
}

export function buildMetadataPatch(source: string, path: string, field: MetadataField, value: string) {
  const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true);
  if ((file as ts.SourceFile & { parseDiagnostics: readonly ts.Diagnostic[] }).parseDiagnostics.length) unsupported();
  const metadata: ts.ObjectLiteralExpression[] = [];
  for (const statement of file.statements) {
    if (ts.isExpressionStatement(statement) && ts.isStringLiteral(statement.expression) && statement.expression.text === "use client") unsupported();
    if (!ts.isVariableStatement(statement) || !statement.modifiers?.some(({ kind }) => kind === ts.SyntaxKind.ExportKeyword)) continue;
    for (const declaration of statement.declarationList.declarations) {
      if (!ts.isIdentifier(declaration.name) || declaration.name.text !== "metadata") continue;
      if (!declaration.initializer || !ts.isObjectLiteralExpression(declaration.initializer)
        || !(statement.declarationList.flags & ts.NodeFlags.Const)) unsupported();
      metadata.push(declaration.initializer);
    }
  }
  if (metadata.length !== 1) unsupported();
  let object = metadata[0];
  const keys = metadataFields[field];
  const [first, second] = keys;
  if (second) {
    const parent = namedProperty(object, first);
    if (!parent) return insertProperty(source, file, object, first, `{ ${second}: ${JSON.stringify(value)} }`, value);
    if (!ts.isObjectLiteralExpression(parent.initializer)) unsupported();
    object = parent.initializer;
  }
  const key = second ?? first;
  const property = namedProperty(object, key);
  if (!property) return insertProperty(source, file, object, key, JSON.stringify(value), value);
  if (!ts.isStringLiteral(property.initializer) && !ts.isNoSubstitutionTemplateLiteral(property.initializer)) unsupported();
  if (property.initializer.text === value) throw new ApiError("The source already contains this value.", 409);
  const start = property.initializer.getStart(file);
  const end = property.initializer.end;
  const replacement = JSON.stringify(value);
  const prefix = source.slice(property.getStart(file), start);
  return {
    content: source.slice(0, start) + replacement + source.slice(end),
    before: property.initializer.text, after: value,
    removed: prefix + source.slice(start, end), added: prefix + replacement,
    line: file.getLineAndCharacterOfPosition(start).line + 1,
  };
}

function insertProperty(source: string, file: ts.SourceFile, object: ts.ObjectLiteralExpression, key: string, literal: string, value: string) {
  const start = object.getStart(file) + 1;
  const comma = object.properties.length ? "," : "";
  const added = `${key}: ${literal}${comma}`;
  return {
    content: source.slice(0, start) + ` ${added} ` + source.slice(start),
    before: null, after: value, removed: null, added,
    line: file.getLineAndCharacterOfPosition(start).line + 1,
  };
}
