/**
 * HTTP client for the /api/* backend.
 * All functions return typed responses validated by the caller.
 */
import type { Trade, Account, Instrument, CreateTrade, UpdateTrade, CloseTradeRequest, DailyRoutine, UpdateRoutine } from './schema'

import type { DashboardStats, TodayRoutine, TradeFilters } from './repository/types'

export type { DashboardStats, TodayRoutine }

const BASE = '/api'

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  })
  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText)
    throw new Error(`API ${res.status}: ${text}`)
  }
  return res.json() as Promise<T>
}

// --- Trades ---

export function getTrades(params?: TradeFilters) {
  const query = new URLSearchParams(
    Object.fromEntries(Object.entries(params ?? {}).filter(([, v]) => v != null)) as Record<
      string,
      string
    >,
  ).toString()
  return request<Trade[]>(`/trades${query ? `?${query}` : ''}`)
}

export function getTrade(id: string) {
  return request<Trade>(`/trades/${id}`)
}

export function createTrade(data: CreateTrade) {
  return request<Trade>('/trades', { method: 'POST', body: JSON.stringify(data) })
}

export function updateTrade(id: string, data: UpdateTrade) {
  return request<Trade>(`/trades/${id}`, { method: 'PATCH', body: JSON.stringify(data) })
}

export function closeTrade(id: string, data: CloseTradeRequest) {
  return request<Trade>(`/trades/${id}/close`, { method: 'POST', body: JSON.stringify(data) })
}

// --- Accounts ---

export function getAccounts() {
  return request<Account[]>('/accounts')
}

export function getAccount(id: string) {
  return request<Account>(`/accounts/${id}`)
}

// --- Instruments ---

export function getInstruments(journalId?: string) {
  const qs = journalId ? `?journalId=${journalId}` : ''
  return request<Instrument[]>(`/instruments${qs}`)
}

export function getInstrument(id: string) {
  return request<Instrument>(`/instruments/${id}`)
}

// --- Dashboard stats ---

export function getDashboardStats(accountId: string) {
  return request<DashboardStats>(`/stats/dashboard?accountId=${accountId}`)
}

// --- Routines ---

export function getTodayRoutine(accountId?: string, date?: string) {
  const params = new URLSearchParams()
  if (accountId) params.set('accountId', accountId)
  if (date) params.set('date', date)
  const qs = params.toString()
  return request<TodayRoutine>(`/routines/today${qs ? `?${qs}` : ''}`)
}

export function updateRoutine(data: UpdateRoutine) {
  return request<DailyRoutine>('/routines/today', {
    method: 'PATCH',
    body: JSON.stringify(data),
  })
}

export function getRecentRoutines(limit = 7) {
  return request<DailyRoutine[]>(`/routines/recent?limit=${limit}`)
}

// --- Image upload ---

export async function uploadTradeImage(tradeId: string, file: File): Promise<void> {
  const formData = new FormData()
  formData.append('file', file)
  formData.append('tradeId', tradeId)
  const res = await fetch(`${BASE}/upload-image`, { method: 'POST', body: formData })
  if (!res.ok) throw new Error(`Upload failed: ${res.statusText}`)
}
