import type { ParsedDoc, SyntaxOptions } from "@fumadocs-editor/core/parse";
import type { UiComponentSpec } from "./components/spec";

interface Entry {
  source: string;
  components: UiComponentSpec[];
  options: SyntaxOptions;
  parsed: ParsedDoc;
}

const MAX = 8;
const cache = new Map<string, Entry>();

const EMPTY_OPTIONS: SyntaxOptions = {};

export function sameOptions(a: SyntaxOptions = EMPTY_OPTIONS, b: SyntaxOptions = EMPTY_OPTIONS) {
  if (a === b) return true;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)] as (keyof SyntaxOptions)[]);
  for (const key of keys) if (a[key] !== b[key]) return false;
  return true;
}

let parseModule: Promise<typeof import("@fumadocs-editor/core/parse")> | undefined;

function loadParse() {
  return (parseModule ??= import("@fumadocs-editor/core/parse"));
}

export async function parseDocCached(
  key: string | undefined,
  source: string,
  components: UiComponentSpec[],
  options: SyntaxOptions = EMPTY_OPTIONS,
): Promise<ParsedDoc> {
  if (key !== undefined) {
    const hit = cache.get(key);
    if (
      hit &&
      hit.source === source &&
      hit.components === components &&
      sameOptions(hit.options, options)
    ) {
      cache.delete(key);
      cache.set(key, hit);
      return hit.parsed;
    }
  }
  const { parseMdxToDoc, createSyntax } = await loadParse();
  const parsed = parseMdxToDoc(source, createSyntax(components, options));
  if (key !== undefined) {
    cache.delete(key);
    cache.set(key, { source, components, options, parsed });
    if (cache.size > MAX) cache.delete(cache.keys().next().value!);
  }
  return parsed;
}
