# Trading Journal

Personal web app to track an FTMO challenge, manage risk, and reinforce trading discipline.

**Stack:** React + Vite + TypeScript + Tailwind + shadcn/ui + Hono + Notion API

---

## How it works

Notion is the database. The Hono server is a mandatory proxy — the Notion API doesn't accept direct browser requests (CORS). In production (Phase 2), the Hono server becomes Vercel Edge Functions.

```
React SPA (Vite)  →  /api/*  →  Hono server  →  @notionhq/client  →  Notion API
```

---

## Getting started

### 1. Install dependencies

```bash
pnpm install
```

### 2. Configure environment

```bash
cp .env.example .env
```

Fill in `.env` with your Notion integration token and database IDs:

```bash
NOTION_TOKEN=secret_xxxxx
NOTION_DB_TRADES=...
NOTION_DB_JOURNALS=...
NOTION_DB_INSTRUMENTS=...
NOTION_DB_RULES=...
NOTION_DB_DAILY_ROUTINES=...
NOTION_DB_WEEKLY_REVIEWS=...
```

> See `docs/NOTION-SCHEMA.md` for the full schema — some properties need to be added manually in Notion before running the app.

### 3. Run

```bash
pnpm dev          # Vite (localhost:5173) + Hono server (localhost:3001) in parallel
```

Or separately:

```bash
pnpm dev:web      # frontend only
pnpm dev:server   # backend only
```

---

## Run with Docker (no terminal needed)

The Docker image runs the whole app — API and built frontend — in one container on **http://localhost:8090**. Notion stays the database, so the container holds no data: you can rebuild or delete it freely.

### First time on a machine (macOS or Windows)

1. Install and open **Docker Desktop** (Windows) or **OrbStack / Docker Desktop** (macOS).
2. Clone the repo and create the `.env` file next to `docker-compose.yml` (copy `.env.example` and fill in the Notion token and database IDs — same file as for local dev). It is read at startup and never copied into the image.
3. Double-click the launcher in the repo folder:
   - **Windows:** `start-docker.bat`
   - **macOS:** `start-docker.command` (first time: right-click → Open, to get past Gatekeeper)

   It builds the image, starts the container and opens the browser at http://localhost:8090. The first build takes a minute or two.

### Day to day

- The container has `restart: unless-stopped`: **it starts by itself whenever Docker starts**, so normally you just open http://localhost:8090.
- Stop / start / restart / view logs from the Docker Desktop (or OrbStack) window: **Containers → trade-journal**.
- **After a `git pull`**, double-click the launcher again: it rebuilds the image with the new code and restarts the container.
- **After changing `.env`**, double-click the launcher again (a plain restart does not reload `env_file`).

### Notes

- Port: 8090 by default. To use another one, add `JOURNAL_PORT=9000` (for example) to `.env` and change the URL in the launcher.
- Port 3001 inside the container is not published, so the container does not clash with `pnpm dev` or algo-farm's API on 3001: dev and Docker can run at the same time.
- Equivalent commands, if you prefer the terminal: `docker compose up -d --build` (start/rebuild), `docker compose down` (stop and remove), `docker compose logs -f` (logs).

---

## Features

| Page | Description |
|---|---|
| **Dashboard** | Equity curve, daily P&L, FTMO progress bars, recent trades |
| **Trade Log** | Full trade history, sortable and filterable |
| **Log Trade** | 5-step wizard — pre-trade note and checklist are mandatory |
| **Risk Calculator** | Live position sizing → "Register Trade" pre-fills the wizard |
| **Analytics** | Win rate, P&L by instrument, mistake breakdown, R:R distribution |
| **Routine Tracker** | Daily checklist, streak counter, weekly review |
| **Settings** | Account config, instrument management, data export |

---

## Project structure

```
src/
├── components/
│   ├── ui/           # shadcn/ui components (do not edit directly)
│   └── dashboard/    # Dashboard-specific components
├── hooks/            # TanStack Query hooks
├── lib/
│   ├── api.ts        # HTTP client → /api/*
│   ├── calculations.ts  # Risk math (unit-tested)
│   ├── checklist.ts  # Hardcoded pre-trade rules
│   └── schema.ts     # Zod schemas
├── pages/            # One file per route
└── stores/           # Zustand UI state

server/
├── notion/           # Pure Notion functions (no Hono dependency)
└── routes/           # Hono route handlers
```

---

## Commands

```bash
pnpm dev              # start frontend + backend
pnpm build            # production build
pnpm lint             # ESLint
npx vitest            # unit tests
npx playwright test   # E2E tests
```

---

## Phases

- **Phase 1 (current):** local MVP, no auth, Notion as database — runs with `pnpm dev` or as a Docker container (see above)
- **Phase 2:** deploy to Vercel + Google OAuth (single user, email whitelist)

See `PLAN.md` for the full roadmap and `docs/STATUS.md` for current progress.
