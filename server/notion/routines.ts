import type { PageObjectResponse } from '@notionhq/client/build/src/api-endpoints'
import { notion, DB } from './client'
import { num, select, richText, titleText, checkbox, dateStart, toRichText } from './helpers'
import type { DailyRoutine, UpdateRoutine, Emotion, MarketBias } from '../../src/lib/schema'

function mapPage(page: PageObjectResponse): DailyRoutine {
  const p = page.properties
  return {
    id: page.id,
    date: dateStart(p, 'Date') ?? titleText(p),
    morningReviewDone: checkbox(p, 'MorningReviewDone'),
    morningReviewTime: richText(p, 'MorningReviewTime'),
    eveningJournalDone: checkbox(p, 'EveningJournalDone'),
    checklistCompleted: num(p, 'ChecklistCompleted'),
    checklistTotal: num(p, 'ChecklistTotal'),
    tradesCount: num(p, 'TradesCount'),
    ruleViolations: num(p, 'RuleViolations'),
    dailyNote: richText(p, 'DailyNote'),
    eveningNote: richText(p, 'EveningNote'),
    emotionAvg: select(p, 'EmotionAvg') as Emotion | null,
    marketBias: select(p, 'MarketBias') as MarketBias | null,
    marketScenarioA: richText(p, 'MarketScenarioA'),
    marketScenarioB: richText(p, 'MarketScenarioB'),
    marketScenarioC: richText(p, 'MarketScenarioC'),
  }
}

/** Finds the routine page for a given ISO date "YYYY-MM-DD", or null. */
async function findByDate(date: string): Promise<PageObjectResponse | null> {
  const response = await notion.databases.query({
    database_id: DB.DAILY_ROUTINES,
    filter: { property: 'Date', date: { equals: date } },
    page_size: 1,
  })
  return (response.results[0] as PageObjectResponse) ?? null
}

export async function getRoutine(date: string): Promise<DailyRoutine | null> {
  const page = await findByDate(date)
  return page ? mapPage(page) : null
}

/** Returns recent routines (most recent first) for streak computation. */
export async function listRecentRoutines(limit = 60): Promise<DailyRoutine[]> {
  const response = await notion.databases.query({
    database_id: DB.DAILY_ROUTINES,
    sorts: [{ property: 'Date', direction: 'descending' }],
    page_size: limit,
  })
  return (response.results as PageObjectResponse[]).map(mapPage)
}

/** Creates today's routine if missing, otherwise patches the given fields. */
export async function upsertRoutine(data: UpdateRoutine): Promise<DailyRoutine> {
  const existing = await findByDate(data.date)

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const properties: Record<string, any> = {}
  if (data.morningReviewDone != null) {
    properties['MorningReviewDone'] = { checkbox: data.morningReviewDone }
    if (data.morningReviewDone && !checkbox(existing?.properties ?? {}, 'MorningReviewDone')) {
      const now = new Date()
      const hh = String(now.getHours()).padStart(2, '0')
      const mm = String(now.getMinutes()).padStart(2, '0')
      properties['MorningReviewTime'] = { rich_text: toRichText(`${hh}:${mm}`) }
    }
  }
  if (data.eveningJournalDone != null)
    properties['EveningJournalDone'] = { checkbox: data.eveningJournalDone }
  if (data.dailyNote != null) properties['DailyNote'] = { rich_text: toRichText(data.dailyNote) }
  if (data.eveningNote != null) properties['EveningNote'] = { rich_text: toRichText(data.eveningNote) }
  if (data.emotionAvg != null) properties['EmotionAvg'] = { select: { name: data.emotionAvg } }
  if (data.marketBias != null) properties['MarketBias'] = { select: { name: data.marketBias } }
  if (data.marketScenarioA != null)
    properties['MarketScenarioA'] = { rich_text: toRichText(data.marketScenarioA) }
  if (data.marketScenarioB != null)
    properties['MarketScenarioB'] = { rich_text: toRichText(data.marketScenarioB) }
  if (data.marketScenarioC != null)
    properties['MarketScenarioC'] = { rich_text: toRichText(data.marketScenarioC) }

  if (existing) {
    const page = (await notion.pages.update({
      page_id: existing.id,
      properties,
    })) as PageObjectResponse
    return mapPage(page)
  }

  const page = (await notion.pages.create({
    parent: { database_id: DB.DAILY_ROUTINES },
    properties: {
      Name: { title: toRichText(data.date) },
      Date: { date: { start: data.date } },
      ...properties,
    },
  })) as PageObjectResponse
  return mapPage(page)
}
