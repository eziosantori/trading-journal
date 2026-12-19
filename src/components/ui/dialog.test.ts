// @vitest-environment jsdom
import { createElement as h } from 'react'
import { describe, it, expect } from 'vitest'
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
})
