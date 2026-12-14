import 'dotenv/config'
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import api from './app'

const PORT = Number(process.env.PORT ?? 3001)

// STATIC_DIR (set in the Docker image) makes this server also serve the built frontend,
// so the whole app runs on one port. In dev, Vite serves the frontend and proxies /api.
const STATIC_DIR = process.env.STATIC_DIR

function buildApp() {
  if (!STATIC_DIR) return api
  const root = new Hono()
  root.route('/', api)
  root.use('*', serveStatic({ root: STATIC_DIR }))
  // SPA fallback: client-side routes (/log-trade, /settings, ...) get index.html
  root.get('*', serveStatic({ path: `${STATIC_DIR}/index.html` }))
  return root
}

serve({ fetch: buildApp().fetch, port: PORT }, () => {
  console.log(`[server] running at http://localhost:${PORT}`)
  console.log(`[server] health check: http://localhost:${PORT}/api/health`)
  if (STATIC_DIR) console.log(`[server] serving frontend from ${STATIC_DIR}`)

  if (!process.env.NOTION_TOKEN) {
    console.warn('[server] ⚠️  NOTION_TOKEN not set — copy .env.example to .env and fill in values')
  }
})
