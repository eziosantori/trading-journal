import * as api from '../api'
import type { JournalRepository } from './types'

/** Repository backed by the local Hono server (`/api/*`). */
export const httpBackendRepository: JournalRepository = {
  getTrades: (filters) => api.getTrades(filters),
  getTrade: (id) => api.getTrade(id),
  createTrade: (data) => api.createTrade(data),
  updateTrade: (id, data) => api.updateTrade(id, data),
  closeTrade: (id, data) => api.closeTrade(id, data),
  uploadTradeImage: (tradeId, file) => api.uploadTradeImage(tradeId, file),
  getAccounts: () => api.getAccounts(),
  getAccount: (id) => api.getAccount(id),
  getInstruments: (journalId) => api.getInstruments(journalId),
  getInstrument: (id) => api.getInstrument(id),
  getDashboard: (accountId) => api.getDashboardStats(accountId),
  getTodayRoutine: (accountId, date) => api.getTodayRoutine(accountId, date),
  updateRoutine: (data) => api.updateRoutine(data),
  getRecentRoutines: (limit) => api.getRecentRoutines(limit),
}
