import type { PageObjectResponse } from '@notionhq/client/build/src/api-endpoints'
import { notion, DB } from './client'
import { num, select, richText, titleText, dateStart } from './helpers'
import type { Account } from '../../src/lib/schema'

function mapPage(page: PageObjectResponse): Account {
  const p = page.properties
  return {
    id: page.id,
    name: titleText(p),
    broker: select(p, 'Broker'),
    balance: num(p, 'Balance') ?? 0,
    startBalance: num(p, 'StartBalance'),
    currency: select(p, 'Currency') ?? 'USD',
    status: (select(p, 'Status') ?? 'Active') as Account['status'],
    category: select(p, 'Category'),
    challengeType: select(p, 'ChallengeType'),
    profitTargetPct: num(p, 'ProfitTargetPct'),
    maxDailyLossPct: num(p, 'MaxDailyLossPct'),
    maxOverallLossPct: num(p, 'MaxOverallLossPct'),
    minTradingDays: num(p, 'MinTradingDays'),
    description: richText(p, 'Description'),
    date: dateStart(p, 'Date'),
  }
}

export async function listAccounts(): Promise<Account[]> {
  const response = await notion.databases.query({
    database_id: DB.JOURNALS,
    sorts: [{ property: 'Date', direction: 'descending' }],
  })
  return (response.results as PageObjectResponse[]).map(mapPage)
}

export async function getAccount(id: string): Promise<Account> {
  const page = (await notion.pages.retrieve({ page_id: id })) as PageObjectResponse
  return mapPage(page)
}

export async function updateAccount(id: string, data: {
  name?: string
  balance?: number
  startBalance?: number
  category?: string
  challengeType?: string
  profitTargetPct?: number | null
  maxDailyLossPct?: number | null
  maxOverallLossPct?: number | null
  minTradingDays?: number | null
  description?: string
  date?: string
}): Promise<Account> {
  const page = await notion.pages.update({
    page_id: id,
    properties: {
      ...(data.name && { Name: { title: [{ text: { content: data.name } }] } }),
      ...(data.balance != null && { Balance: { number: data.balance } }),
      ...(data.startBalance != null && { StartBalance: { number: data.startBalance } }),
      ...(data.category && { Category: { select: { name: data.category } } }),
      ...(data.challengeType && { ChallengeType: { select: { name: data.challengeType } } }),
      ...(data.profitTargetPct !== undefined && { ProfitTargetPct: { number: data.profitTargetPct } }),
      ...(data.maxDailyLossPct !== undefined && { MaxDailyLossPct: { number: data.maxDailyLossPct } }),
      ...(data.maxOverallLossPct !== undefined && { MaxOverallLossPct: { number: data.maxOverallLossPct } }),
      ...(data.minTradingDays !== undefined && { MinTradingDays: { number: data.minTradingDays } }),
      ...(data.description && { Description: { rich_text: [{ text: { content: data.description } }] } }),
      ...(data.date && { Date: { date: { start: data.date } } }),
    },
  }) as PageObjectResponse
  return mapPage(page)
}

export async function createAccount(data: {
  name: string
  broker?: string
  balance: number
  startBalance: number
  currency?: string
  status?: string
  category?: string
  challengeType?: string
  profitTargetPct?: number
  maxDailyLossPct?: number
  maxOverallLossPct?: number
  minTradingDays?: number
  description?: string
  date?: string
}): Promise<Account> {
  const page = await notion.pages.create({
    parent: { database_id: DB.JOURNALS },
    properties: {
      Name: { title: [{ text: { content: data.name } }] },
      Balance: { number: data.balance },
      StartBalance: { number: data.startBalance },
      ...(data.broker && { Broker: { select: { name: data.broker } } }),
      ...(data.currency && { Currency: { select: { name: data.currency } } }),
      ...(data.status && { Status: { status: { name: data.status } } }),
      ...(data.category && { Category: { select: { name: data.category } } }),
      ...(data.challengeType && { ChallengeType: { select: { name: data.challengeType } } }),
      ...(data.profitTargetPct != null && { ProfitTargetPct: { number: data.profitTargetPct } }),
      ...(data.maxDailyLossPct != null && { MaxDailyLossPct: { number: data.maxDailyLossPct } }),
      ...(data.maxOverallLossPct != null && { MaxOverallLossPct: { number: data.maxOverallLossPct } }),
      ...(data.minTradingDays != null && { MinTradingDays: { number: data.minTradingDays } }),
      ...(data.description && { Description: { rich_text: [{ text: { content: data.description } }] } }),
      ...(data.date && { Date: { date: { start: data.date } } }),
    },
  }) as PageObjectResponse
  return mapPage(page)
}
