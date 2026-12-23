import { describe, it, expect } from 'vitest'
import {
  idFromUrl, pageUrl, unescapeMarkdown, rowText, fetchText, toArray, stringArray,
  relationIds, firstRelationId, numberOrNull, bool, dateStart, dateProperties,
  extractProperties, extractPageId,
} from './shared'

const ID = '0123456789abcdef0123456789abcdef'

describe('ids', () => {
  it('extracts id from url, with or without dashes', () => {
    expect(idFromUrl(`https://app.notion.com/p/${ID}`)).toBe(ID)
    expect(idFromUrl('https://www.notion.so/x/01234567-89ab-cdef-0123-456789abcdef')).toBe(ID)
    expect(idFromUrl('nope')).toBeNull()
    // a title in front of the id, even one that looks like hex: the id is the LAST 32 hex chars
    expect(idFromUrl(`https://www.notion.so/ws/dead-beef-dead-beef-dead-beef-dead-beef-${ID}?pvs=4#x`)).toBe(ID)
    expect(idFromUrl(`https://www.notion.so/Trade-${ID}/`)).toBe(ID)
    expect(idFromUrl(undefined)).toBeNull()
  })
  it('builds page url', () => {
    expect(pageUrl(ID)).toBe(`https://app.notion.com/p/${ID}`)
    expect(() => pageUrl('x')).toThrow()
  })
})

describe('text', () => {
  it('de-escapes markdown', () => {
    expect(unescapeMarkdown('\\[\\{"a":1\\}\\]')).toBe('[{"a":1}]')
    expect(unescapeMarkdown('a\\qb')).toBe('a\\qb')
  })
  it('rowText returns null for empty/non-string', () => {
    expect(rowText('')).toBeNull()
    expect(rowText(3)).toBeNull()
    expect(rowText('a\\_b')).toBe('a_b')
  })
  it('fetchText converts <br />', () => {
    expect(fetchText('a<br />b<br/>c')).toBe('a\nb\nc')
    expect(fetchText(undefined)).toBeNull()
  })
  it('fetchText also removes markdown escapes (single pass)', () => {
    expect(fetchText('a \\[ \\{ \\* \\_ \\\\ \\< > & \\$<br />b')).toBe('a [ { * _ \\ < > & $\nb')
    expect(fetchText('\\<br />')).toBe('<br />')
  })
})

describe('arrays', () => {
  it('parses JSON string and real arrays', () => {
    expect(toArray('["a","b"]')).toEqual(['a', 'b'])
    expect(toArray(['a'])).toEqual(['a'])
    expect(toArray('not json')).toEqual([])
    expect(toArray('{"a":1}')).toEqual([])
    expect(toArray(undefined)).toEqual([])
  })
  it('stringArray filters non-strings', () => {
    expect(stringArray('["a",1,"b"]')).toEqual(['a', 'b'])
  })
  it('relationIds from JSON string and arrays', () => {
    const url = `https://app.notion.com/p/${ID}`
    expect(relationIds(JSON.stringify([url]))).toEqual([ID])
    expect(relationIds([url, 'bad'])).toEqual([ID])
    expect(firstRelationId('[]')).toBeNull()
    expect(firstRelationId([url])).toBe(ID)
  })
})

describe('scalars', () => {
  it('numberOrNull', () => {
    expect(numberOrNull(1.5)).toBe(1.5)
    expect(numberOrNull('2')).toBe(2)
    expect(numberOrNull('')).toBeNull()
    expect(numberOrNull(NaN)).toBeNull()
    expect(numberOrNull(null)).toBeNull()
  })
  it('bool', () => {
    expect(bool(true)).toBe(true)
    expect(bool('__YES__')).toBe(true)
    expect(bool('__NO__')).toBe(false)
    expect(bool(undefined)).toBe(false)
  })
})

describe('dates', () => {
  it('reads expanded date start', () => {
    expect(dateStart({ 'date:OpenDate:start': '2026-01-02' }, 'OpenDate')).toBe('2026-01-02')
    expect(dateStart({}, 'OpenDate')).toBeNull()
  })
  it('writes expanded dates', () => {
    expect(dateProperties('D', '2026-01-02')).toEqual({ 'date:D:start': '2026-01-02', 'date:D:is_datetime': 0 })
    expect(dateProperties('D', '2026-01-02T10:00:00Z')['date:D:is_datetime']).toBe(1)
    expect(dateProperties('D', null)).toEqual({ 'date:D:start': null })
  })
})

describe('extractProperties', () => {
  const body = `<page url="https://app.notion.com/p/${ID}">\n<properties>\n{"Name":"x","Tags":["a"]}\n</properties>\n<content>c</content></page>`
  it('parses block from string and { text }', () => {
    expect(extractProperties(body)).toEqual({ Name: 'x', Tags: ['a'] })
    expect(extractProperties({ text: body })).toEqual({ Name: 'x', Tags: ['a'] })
  })
  it('throws when absent or invalid', () => {
    expect(() => extractProperties('nothing')).toThrow()
    expect(() => extractProperties('<properties>[1]</properties>')).toThrow()
    expect(() => extractProperties('<properties>{bad</properties>')).toThrow()
    expect(() => extractProperties(5)).toThrow()
  })
  it('extractPageId finds url', () => {
    expect(extractPageId(body)).toBe(ID)
    expect(extractPageId('none')).toBeNull()
  })
})
