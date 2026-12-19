import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, HashRouter } from 'react-router-dom'
import App from './App.tsx'
import Toaster from './components/Toaster'
import { createQueryClient } from './lib/queryClient'
import './index.css'

// Default to dark mode; toggled via Settings and persisted in localStorage
const saved = localStorage.getItem('theme')
if (saved === 'light') {
  document.documentElement.classList.remove('dark')
} else {
  document.documentElement.classList.add('dark')
}

// Artifact pages are served from a static file path, so only hash routing works there.
const Router = import.meta.env.VITE_RUNTIME === 'artifact' ? HashRouter : BrowserRouter

const queryClient = createQueryClient()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <Router>
        <App />
        <Toaster />
      </Router>
    </QueryClientProvider>
  </StrictMode>,
)
