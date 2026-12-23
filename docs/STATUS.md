# Project Status

**Last updated:** 2026-03-05
**Current phase:** Phase 1 — in progress

---

## Artifact port (claude.ai) — branch `feat/claude-artifact-runtime`

Plan, decisions and log: `docs/artifact-port/PLAN.md`. Formats checked against the real connector: `docs/artifact-port/SPIKE.md`. Route inventory: `docs/artifact-port/MAPPING.md`.

| Area | State |
|---|---|
| Two runtimes (`VITE_RUNTIME`) | Done: local Hono backend and the artifact (Notion connector) share one UI through `JournalRepository` |
| Reads via connector | Done: trades, accounts, instruments, dashboard, routines (pagination, full-URL relation filters) |
| Writes via connector | Done for trades (create, update, partial/final close) and the daily routine; routine writes not yet tried live |
| Not ported | Rules read, account/instrument create/update, image upload (see MAPPING.md "Non portabile") |
| CSV export | Local: download. Artifact: copy to clipboard |
| Known limits | Notion query quota shared by the workspace (no polling in the artifact); routine find-then-create is not atomic; writes are never retried |

Build and check: `npm run build` (local), `npm run build:artifact` (artifact, `dist-artifact/`), `npx vitest run`, `npm run lint`.

---

## Phase Summary

| Phase | Status | Description |
|---|---|---|
| Phase 0: Planning | ✅ Done | PLAN.md, docs/*, Notion schema defined |
| Phase 1: Local MVP | 🔄 In progress | React + Hono + Notion API, localhost |
| Phase 2: CDN + Auth | ⏳ Not started | Vercel deploy, JWT auth |

---

## Phase 1 — Checklist

### Project Setup
- [x] Vite + React + TypeScript scaffold
- [x] Dependencies: Tailwind, shadcn/ui, Hono, @notionhq/client, TanStack Query, Zustand, React Router, React Hook Form, Zod, Recharts
- [x] `vite.config.ts` proxy `/api/*` → `localhost:3001`
- [x] `server/` with Hono entry point
- [x] `.env` and `.env.example` with all Notion database IDs

### Notion: Prepare the Databases
- [x] Add to **Trades**: `SL`, `TP`, `ATR14`, `RR_Ratio`, `Leverage`, `RiskAmount`, `PreTradeNote`, `LessonLearned`, `Mistakes`, `ChecklistScore`, `Screenshots`
- [x] Add to **Journals**: `StartBalance`, `Currency`, `ChallengeType`, `ProfitTargetPct`, `MaxDailyLossPct`, `MaxOverallLossPct`, `MinTradingDays`
- [x] Add to **Instruments**: `ATR14`, `ATRUpdatedAt`
- [ ] Create **Rules** database with Ezio's 10 default rules
- [ ] Create **DailyRoutines** database
- [ ] Create **WeeklyReviews** database
- [x] Notion integration token obtained
- [x] All 6 database IDs in `.env`
- [ ] Replace sample data: real FTMO account + US100/XAUUSD instruments

### Backend (server/)
- [x] `server/notion/client.ts`
- [x] `server/notion/trades.ts` — listTrades, getTrade, createTrade, updateTrade
- [x] `server/notion/accounts.ts` — listAccounts, getAccount
- [x] `server/notion/instruments.ts` — listInstruments, getInstrument
- [x] `server/notion/helpers.ts` — property mappers
- [x] `server/routes/trades.ts`, accounts.ts, instruments.ts, rules.ts, stats.ts
- [x] `server/routes/stats.ts` — dashboard metrics endpoint
- [ ] `server/notion/files.ts` — screenshot upload via FileUpload API
- [ ] Notion pagination handling (has_more + next_cursor)

### Frontend Core
- [x] App shell: sidebar + React Router routing
- [x] `src/lib/calculations.ts`
- [x] `src/lib/checklist.ts`
- [x] `src/lib/schema.ts` — Zod schemas
- [x] `src/lib/api.ts` — fetch wrappers
- [x] `src/stores/uiStore.ts` — Zustand
- [x] `src/hooks/useDashboard.ts`
- [x] `src/hooks/useTrades.ts`
- [x] `src/hooks/useInstruments.ts`

### Pages
- [x] **Dashboard** — equity curve, daily metrics, FTMO progress, recent trades
- [x] **Risk Calculator** — live calculation + "Register Trade" → pre-fill wizard
- [x] **Trade Log** — table + filters + CSV export
- [x] **Log Trade** — 5-step wizard (pre-trade note + checklist mandatory)
- [x] **Analytics** — win rate, P&L by instrument, mistakes, R:R
- [x] **Routine Tracker** — daily checklist (morning/evening), streak, anti-overtrading guardrail. ⏳ Weekly review form da fare
- [ ] **Settings** — account config, instruments, active rules

### Testing — Unit (Vitest)

Strategy: cover pure business logic only. No DOM, no live Notion connection.

- [x] `src/lib/calculations.test.ts` — 22 tests (riskAmount, riskPercent, positionSize, rrRatio, atrStopLoss, tradePnL, isRiskWithinLimit)
- [x] `src/lib/checklist.test.ts` — 7 tests (getChecklist: rule count, G12 conditional, no rule leaks)
- [x] `src/lib/schema.test.ts` — 13 tests (CreateTradeSchema: required preTradeNote, riskPercent max, positive values; UpdateTradeSchema: all optional)
- [x] `server/notion/helpers.test.ts` — 25 tests (num, select, multiSelect, richText, titleText, dateStart, relation, checkbox, toRichText + null/missing edge cases)

### Testing — E2E (Playwright)
- [ ] Risk Calculator → Register Trade: pre-filled values in wizard
- [ ] Dashboard: FTMO metrics load with mock server data

---

## Phase 2 — Checklist

- [ ] Create Vercel project
- [ ] Adapt Hono routes for Vercel Edge Functions (or use `@hono/vercel`)
- [ ] Create Google OAuth 2.0 Client ID in Google Cloud Console
- [ ] Add `@hono/oauth-providers` and implement `/api/auth/google` + `/api/auth/google/callback` routes
- [ ] Add JWT session middleware (signs a cookie after successful Google login)
- [ ] Set `ALLOWED_EMAIL` to restrict access to Ezio's Google account only
- [ ] Configure all env vars in Vercel dashboard (`NOTION_TOKEN`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `ALLOWED_EMAIL`, `AUTH_SECRET`)
- [ ] Configure Google Cloud Console: add Vercel domain to allowed redirect URIs
- [ ] Configure `VITE_API_URL` to point to Vercel in production
- [ ] Custom domain
- [ ] Production smoke test

---

## Open Decisions

| Topic | Status | Notes |
|---|---|---|
| Phase 2 auth library | ✅ Decided | Google OAuth via `@hono/oauth-providers` + JWT session cookie |
| Partial closes structure | ✅ Decided | Option A: JSON array in `PartialCloses` Rich Text field. UI calculates PnL per partial and total at final close. Modal in Trade Log row. |
| Real FTMO data | ⚠️ Pending | Delete sample data (AAPL, EUR/USD, TSLA, Fidelity, etc.) and enter real account + instruments |
| Notion database naming | ⚠️ Verify | "Journals" → rename to "Accounts" for clarity? |
| Finviz Reports | 🔵 Future | Not included in Phase 1 or 2 |

---

## External Dependencies

| Service | Phase | Status |
|---|---|---|
| Notion Workspace | 1 | ✅ Exists |
| Notion Integration Token | 1 | ⏳ To be created |
| Vercel Account | 2 | ⏳ To be created |
| Custom domain | 2 | ⏳ Optional |
