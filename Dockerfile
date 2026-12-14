# Trade Journal — single container: Hono API + built React frontend on one port.
FROM node:22-alpine

WORKDIR /app
RUN corepack enable

# Dependencies first (cached unless package.json / lockfile change)
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

# Source + frontend build (vite only: the full `pnpm build` also type-checks tests)
COPY . .
RUN pnpm exec vite build

ENV NODE_ENV=production \
    PORT=3001 \
    STATIC_DIR=./dist

EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD wget -qO- http://localhost:3001/api/health || exit 1

CMD ["pnpm", "exec", "tsx", "server/index.ts"]
