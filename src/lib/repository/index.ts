import { httpBackendRepository } from './http'
import { mcpRepository } from './mcp'
import type { JournalRepository } from './types'

export type { JournalRepository, DashboardStats, TodayRoutine, TradeFilters } from './types'

// `VITE_RUNTIME=artifact` → Notion connector (claude.ai artifact); otherwise the local Hono backend.
// The connector client touches `claude` lazily, so the HTTP build never needs it.
export const repository: JournalRepository =
  import.meta.env.VITE_RUNTIME === 'artifact' ? mcpRepository : httpBackendRepository
