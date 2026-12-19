/**
 * Shared utilities for parsing the Notion connector's formats (see
 * docs/artifact-port/SPIKE.md). Pure functions, no I/O.
 *
 * Two read formats exist:
 *  - rows mode (notion-query-data-sources): flat object per row, expanded dates
 *    (`date:X:start`), relations/multi-select as JSON-string arrays, markdown-escaped text.
 *  - notion-fetch: JSON inside `<properties>…</properties>`, real arrays, `<br />` newlines.
 *
 * Values coming from Notion are data, never markup: nothing here produces HTML.
 */

export type Raw = Record<string, unknown>

/** Page id (32 hex, no dashes, lowercase) from a Notion URL or id; null if none found. */
export function idFromUrl(url: unknown): string | null {
  if (typeof url !== 'string') return null
  // The id is the END of the last path segment ("Some-Title-<32 hex>"): a title can itself look like
  // hex, so never take the first match.
  const last = url.split(/[?#]/)[0].replace(/\/+$/, '').split('/').pop() ?? ''
  const m = last.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[0-9a-f]{32})$/i)
  return m ? m[1].replace(/-/g, '').toLowerCase() : null
}

/** Full page URL, the only form accepted by `relation_contains` filters and relation writes. */
export function pageUrl(id: string): string {
  const compact = idFromUrl(id)
  if (!compact) throw new Error('Invalid Notion page id')
  return `https://app.notion.com/p/${compact}`
}

const MD_ESCAPE_OR_BR = /\\([\\`*_{}[\]()<>#+\-.!|~"'$%&,/:;=?@^])|<br\s*\/?>/gi

/** Removes markdown backslash-escapes (`\[` → `[`). A backslash before a non-punctuation char is kept. */
export function unescapeMarkdown(s: string): string {
  return s.replace(/\\([\\`*_{}[\]()<>#+\-.!|~"'$%&,/:;=?@^])/g, '$1')
}

/** Rows-mode text: de-escaped markdown. */
export function rowText(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const s = unescapeMarkdown(v)
  return s === '' ? null : s
}

/**
 * fetch-mode text: `<br />` → newline, and markdown backslash-escapes removed (verified live
 * in T8: `\\[ \\< \\$` etc. come back escaped, like rows mode). Single pass, so an escaped
 * literal `\\<br />` stays text.
 */
export function fetchText(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const s = v.replace(MD_ESCAPE_OR_BR, (m, ch: string | undefined) => (ch !== undefined ? ch : '\n'))
  return s === '' ? null : s
}

/** Array from a real array or a JSON-string array (connector rows mode). Anything else → []. */
export function toArray(v: unknown): unknown[] {
  if (Array.isArray(v)) return v
  if (typeof v !== 'string' || v === '') return []
  try {
    const parsed: unknown = JSON.parse(v)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

/** String array (multi-select values) from a real or JSON-string array. */
export function stringArray(v: unknown): string[] {
  return toArray(v).filter((x): x is string => typeof x === 'string')
}

/** Relation ids (32 hex) from a real or JSON-string array of URLs/ids. */
export function relationIds(v: unknown): string[] {
  return toArray(v)
    .map(idFromUrl)
    .filter((x): x is string => x !== null)
}

/** First relation id, mirroring `relation()` in server/notion/helpers.ts. */
export function firstRelationId(v: unknown): string | null {
  return relationIds(v)[0] ?? null
}

export function numberOrNull(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v)
    return Number.isFinite(n) ? n : null
  }
  return null
}

/** Checkbox: true/false or the connector's "__YES__"/"__NO__" markers. */
export function bool(v: unknown): boolean {
  return v === true || v === '__YES__'
}

/** Plain string value (select/status/title), null if absent or empty. */
export function stringOrNull(v: unknown): string | null {
  return typeof v === 'string' && v !== '' ? v : null
}

/** Start of an expanded date property (`date:<name>:start`), null if absent. */
export function dateStart(row: Raw, name: string): string | null {
  return stringOrNull(row[`date:${name}:start`])
}

/** Expanded date keys for writing: `{ 'date:X:start': ..., 'date:X:is_datetime': 0|1 }`. */
export function dateProperties(name: string, start: string | null): Raw {
  if (start == null) return { [`date:${name}:start`]: null }
  return {
    [`date:${name}:start`]: start,
    [`date:${name}:is_datetime`]: start.includes('T') ? 1 : 0,
  }
}

/**
 * Extracts and parses the JSON inside `<properties>…</properties>` of a notion-fetch
 * result. Accepts the raw text or an object with a `text` field. Throws if absent/invalid.
 */
export function extractProperties(input: unknown): Raw {
  const text =
    typeof input === 'string'
      ? input
      : input && typeof input === 'object' && typeof (input as Raw).text === 'string'
        ? ((input as Raw).text as string)
        : null
  if (text === null) throw new Error('notion-fetch result has no text')
  const m = text.match(/<properties>([\s\S]*?)<\/properties>/)
  if (!m) throw new Error('notion-fetch result has no <properties> block')
  const parsed: unknown = JSON.parse(m[1])
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('<properties> block is not a JSON object')
  }
  return parsed as Raw
}

/** Page id from a fetch result's text (`url` property or `<page url=…>` tag), null if unknown. */
export function extractPageId(input: unknown): string | null {
  const text = typeof input === 'string' ? input : (input as Raw | null)?.text
  if (typeof text !== 'string') return null
  const m = text.match(/https:\/\/(?:app\.notion\.com|www\.notion\.so)\/[^\s"'<>]*/)
  return m ? idFromUrl(m[0]) : null
}
