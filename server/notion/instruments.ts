import type { PageObjectResponse } from '@notionhq/client/build/src/api-endpoints'
import { notion, DB } from './client'
import { num, select, richText, titleText, dateStart, checkbox, relation } from './helpers'
import type { Instrument } from '../../src/lib/schema'

function mapPage(page: PageObjectResponse): Instrument {
  const p = page.properties
  return {
    id: page.id,
    name: titleText(p),
    symbol: richText(p, 'Symbol') ?? '',
    type: (select(p, 'Type') ?? 'index') as Instrument['type'],
    leverage: num(p, 'Leverage') ?? 1,
    marketOpen: richText(p, 'MarketOpen'),
    marketClose: richText(p, 'MarketClose'),
    currency: select(p, 'Currency'),
    active: checkbox(p, 'Active'),
    pipValue: num(p, 'PipValue') ?? 1,
    contractSize: num(p, 'ContractSize') ?? 1,
    tickSize: num(p, 'TickSize') ?? 0.01,
    atr14: num(p, 'ATR14'),
    atrUpdatedAt: dateStart(p, 'ATRUpdatedAt'),
    journalId: relation(p, 'JournalId'),
  }
}

export async function listInstruments(activeOnly = true, journalId?: string): Promise<Instrument[]> {
  const filters: object[] = []
  if (activeOnly) filters.push({ property: 'Active', checkbox: { equals: true } })
  if (journalId) filters.push({ property: 'JournalId', relation: { contains: journalId } })

  const response = await notion.databases.query({
    database_id: DB.INSTRUMENTS,
    filter: filters.length === 0 ? undefined
      : filters.length === 1 ? (filters[0] as Parameters<typeof notion.databases.query>[0]['filter'])
      : { and: filters } as Parameters<typeof notion.databases.query>[0]['filter'],
    sorts: [{ property: 'Name', direction: 'ascending' }],
  })
  return (response.results as PageObjectResponse[]).map(mapPage)
}

export async function getInstrument(id: string): Promise<Instrument> {
  const page = (await notion.pages.retrieve({ page_id: id })) as PageObjectResponse
  return mapPage(page)
}

export async function updateInstrument(id: string, data: {
  leverage?: number
  pipValue?: number
  contractSize?: number
  tickSize?: number
  active?: boolean
}): Promise<Instrument> {
  const page = await notion.pages.update({
    page_id: id,
    properties: {
      ...(data.leverage != null && { Leverage: { number: data.leverage } }),
      ...(data.pipValue != null && { PipValue: { number: data.pipValue } }),
      ...(data.contractSize != null && { ContractSize: { number: data.contractSize } }),
      ...(data.tickSize != null && { TickSize: { number: data.tickSize } }),
      ...(data.active != null && { Active: { checkbox: data.active } }),
    },
  }) as PageObjectResponse
  return mapPage(page)
}

export async function createInstrument(data: {
  name: string
  symbol: string
  type?: string
  leverage?: number
  pipValue?: number
  contractSize?: number
  tickSize?: number
  currency?: string
  marketOpen?: string
  marketClose?: string
  active?: boolean
  journalId?: string
}): Promise<Instrument> {
  const page = await notion.pages.create({
    parent: { database_id: DB.INSTRUMENTS },
    properties: {
      Name: { title: [{ text: { content: data.name } }] },
      Symbol: { rich_text: [{ text: { content: data.symbol } }] },
      ...(data.type && { Type: { select: { name: data.type } } }),
      ...(data.leverage != null && { Leverage: { number: data.leverage } }),
      ...(data.pipValue != null && { PipValue: { number: data.pipValue } }),
      ...(data.contractSize != null && { ContractSize: { number: data.contractSize } }),
      ...(data.tickSize != null && { TickSize: { number: data.tickSize } }),
      ...(data.currency && { Currency: { select: { name: data.currency } } }),
      ...(data.marketOpen && { MarketOpen: { rich_text: [{ text: { content: data.marketOpen } }] } }),
      ...(data.marketClose && { MarketClose: { rich_text: [{ text: { content: data.marketClose } }] } }),
      Active: { checkbox: data.active ?? true },
      ...(data.journalId && { JournalId: { relation: [{ id: data.journalId }] } }),
    },
  }) as PageObjectResponse
  return mapPage(page)
}
