import { httpBackendRepository } from './http'
import type { JournalRepository } from './types'

export type { JournalRepository, DashboardStats, TodayRoutine, TradeFilters } from './types'

// Selection point: T5 adds the `VITE_RUNTIME === 'artifact'` branch here.
export const repository: JournalRepository = httpBackendRepository
