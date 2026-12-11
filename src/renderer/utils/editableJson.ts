/**
 * The document editor's dialect: JSON plus shell-style `ObjectId("…")` and
 * `ISODate("…")`, which stand for the `{$oid}` / `{$date}` Extended JSON the
 * main process sends and expects back. Dates must round-trip as `{$date}`, or
 * a save writes them back as strings.
 */

import { DEFAULT_SCHEMA, Type, dump, loadAll } from 'js-yaml';

// Shell-style pretty print: {$oid:"x"} → ObjectId("x"), {$date:"x"} → ISODate("x")
export function prettyDoc(doc: any): string {
  return JSON.stringify(doc, null, 2)
    .replace(/\{\s*"\$oid":\s*"([0-9a-fA-F]{24})"\s*\}/g, 'ObjectId("$1")')
    .replace(/\{\s*"\$date":\s*"([^"\\]+)"\s*\}/g, 'ISODate("$1")');
}

export function normalizePretty(text: string): string {
  return text
    .replace(/ObjectId\(\s*"([0-9a-fA-F]{24})"\s*\)/g, '{"$$oid":"$1"}')
    .replace(/ObjectId\(\s*'([0-9a-fA-F]{24})'\s*\)/g, '{"$$oid":"$1"}')
    .replace(/ISODate\(\s*"([^"]+)"\s*\)/g, '{"$$date":"$1"}')
    .replace(/ISODate\(\s*'([^']+)'\s*\)/g, '{"$$date":"$1"}');
}

export function formatJson(raw: string): string {
  try { return prettyDoc(JSON.parse(normalizePretty(raw))); } catch { return raw; }
}

export function validateJson(raw: string): string | null {
  try { JSON.parse(normalizePretty(raw)); return null; } catch (e: any) { return e.message; }
}

export function parseEditable(raw: string): any {
  return JSON.parse(normalizePretty(raw));
}

// ── The editors' YAML tab ────────────────────────────────────────────────────
export type DocFormat = 'json' | 'yaml';

// Implicit types only match plain scalars, so a quoted "ObjectId(…)" stays a
// string (and `dump` quotes such a string by itself).
const shellType = (name: string, key: '$oid' | '$date', value: string) => {
  const re = new RegExp(`^${name}\\(\\s*(["'])(${value})\\1\\s*\\)$`);
  return new Type(`tag:boxy,2026:${name}`, {
    kind: 'scalar',
    resolve: (s: any) => typeof s === 'string' && re.test(s),
    construct: (s: string) => ({ [key]: re.exec(s)![2] }),
    predicate: (o: any) => typeof o?.[key] === 'string' && Object.keys(o).length === 1 && re.test(`${name}("${o[key]}")`),
    represent: (o: any) => `${name}("${o[key]}")`,
  });
};
const YAML_SCHEMA = DEFAULT_SCHEMA.extend({
  implicit: [shellType('ObjectId', '$oid', '[0-9a-fA-F]{24}'), shellType('ISODate', '$date', '[^"\']+')],
});

export function toText(doc: any, format: DocFormat): string {
  if (format === 'json') return prettyDoc(doc);
  if (doc && !Array.isArray(doc) && Object.keys(doc).length === 0) return '';
  return dump(doc, { schema: YAML_SCHEMA, lineWidth: -1, noRefs: true });
}

export function parseText(raw: string, format: DocFormat): any {
  if (format === 'json') return parseEditable(raw);
  const docs = loadAll(raw, null, { schema: YAML_SCHEMA }).filter(d => d != null);
  if (!docs.length) throw new Error('Empty document');
  // A bare YAML timestamp loads as a Date; the editors speak {$date}.
  return JSON.parse(JSON.stringify(docs.length === 1 ? docs[0] : docs, function (this: any, key, value) {
    if (this[key] instanceof Date) return { $date: this[key].toISOString() };
    if (typeof value === 'number' && !Number.isFinite(value)) throw new Error(`${key}: not a finite number`);
    return value;
  }));
}

const isMapping = (d: unknown) => typeof d === 'object' && d !== null && !Array.isArray(d);

/** One document, as the edit modal saves it. */
export function parseDoc(raw: string, format: DocFormat): any {
  const doc = parseText(raw, format);
  if (!isMapping(doc)) throw new Error('Expected a single document');
  return doc;
}

/** One document or a list of them, as the add modal inserts them. */
export function parseNewDocs(raw: string, format: DocFormat): any[] {
  const docs = [parseText(raw, format)].flat();
  if (!docs.length || !docs.every(isMapping)) throw new Error('Expected a document or a list of documents');
  return docs;
}

export function formatText(raw: string, format: DocFormat): string {
  try { return toText(parseText(raw, format), format); } catch { return raw; }
}

// Text that does not parse is left alone, so YAML pasted under the JSON tab
// becomes valid by switching tab.
export function convertText(raw: string, from: DocFormat, to: DocFormat): string {
  if (!raw.trim()) return to === 'json' ? '{\n  \n}' : '';
  try { return toText(parseText(raw, from), to); } catch { return raw; }
}
