// @vitest-environment jsdom
import { createElement as h } from 'react'
import { describe, it, expect } from 'vitest'
import { flushSync } from 'react-dom'
import { render, screen, fireEvent } from '@testing-library/react'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from './dialog'
import Toaster from '../Toaster'
import { useToastStore } from '@/lib/toastStore'

describe('Dialog and toast', () => {
  it('stays open when the toast is clicked, closes on Escape', async () => {
    useToastStore.setState({ toasts: [{ id: 1, message: 'boom' }] })
    render(
      h(
        'div',
        null,
        h(Dialog, { defaultOpen: true }, h(DialogContent, null, h(DialogTitle, null, 'T'), h(DialogDescription, null, 'D'))),
        h(Toaster),
      ),
    )
    const alert = screen.getByRole('alert', { hidden: true })
    fireEvent.pointerDown(alert)
    fireEvent.click(alert)
    expect(screen.queryByRole('dialog')).not.toBeNull()
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('on touch, closing the toast with its X does not close the dialog (Radix decides on click)', async () => {
    useToastStore.setState({ toasts: [{ id: 2, message: 'boom' }] })
    render(
      h(
        'div',
        null,
        h(Dialog, { defaultOpen: true }, h(DialogContent, null, h(DialogTitle, null, 'T'), h(DialogDescription, null, 'D'))),
        h(Toaster),
      ),
    )
    await new Promise((r) => setTimeout(r, 20)) // Radix arms its document listeners on a timeout
    const x = screen.getByLabelText('Chiudi', { selector: 'button' })
    // In a browser the microtask checkpoint after React's root listener flushes the click's state
    // update (the toast disappears) BEFORE Radix's document-level click listener runs. A script-
    // dispatched event has no such checkpoint, so flush by hand at the same point.
    const flush = () => flushSync(() => {})
    document.addEventListener('click', flush, { once: true })
    const down = new Event('pointerdown', { bubbles: true, cancelable: true })
    Object.defineProperty(down, 'pointerType', { value: 'touch' })
    x.dispatchEvent(down)
    const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    const prev = env.IS_REACT_ACT_ENVIRONMENT
    env.IS_REACT_ACT_ENVIRONMENT = false
    try {
      x.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    } finally {
      env.IS_REACT_ACT_ENVIRONMENT = prev
    }
    expect(x.isConnected).toBe(false)
    expect(screen.queryByRole('dialog')).not.toBeNull()
  })
})

