import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import path from 'path'

// vitest.config.ts runs mergeConfig() on this export, so it must stay a plain object.
// The artifact build (`vite build --mode artifact`) is read from argv: relative asset
// paths and output in dist-artifact/, served as a static multi-file folder on claude.ai.
const argv = process.argv
const modeFlag = argv.indexOf('--mode')
const mode = modeFlag >= 0 ? argv[modeFlag + 1] : argv.find((a) => a.startsWith('--mode='))?.slice('--mode='.length)
const isArtifact = mode === 'artifact'

export default defineConfig({
  base: isArtifact ? './' : '/',
  plugins: [react()],
  build: {
    outDir: isArtifact ? 'dist-artifact' : 'dist',
  },
  test: {
    environment: 'jsdom',
    setupFiles: [],
    globals: true,
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
})
