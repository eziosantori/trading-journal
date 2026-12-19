/**
 * Notion data sources (connector `collection://` ids) and connector tool names.
 * Trades/Journals/Instruments verified in docs/artifact-port/SPIKE.md; Daily Routines
 * and Rules read from their schema via notion-fetch (T5). These are workspace ids,
 * not secrets.
 */
export const NOTION_SERVER = 'Notion'

export const TOOLS = {
  query: 'notion-query-data-sources',
  fetch: 'notion-fetch',
  create: 'notion-create-pages',
  update: 'notion-update-page',
} as const

export const SOURCES = {
  trades: 'collection://3115e61f-183d-80a3-bd2a-000beadbc475',
  accounts: 'collection://3115e61f-183d-80fd-b131-000bda8a75ff',
  instruments: 'collection://3115e61f-183d-8083-8b25-000bd92998aa',
  dailyRoutines: 'collection://3155e61f-183d-80d3-9775-000b38a22f93',
  // Rules: id from search only, property names not re-checked (no repository method uses it yet).
  rules: 'collection://3155e61f-183d-8060-a8e4-000ba28693bc',
} as const
