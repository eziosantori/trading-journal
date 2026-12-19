// @vitest-environment jsdom
import { createElement as h } from 'react'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, act, cleanup } from '@testing-library/react'
import { InlineError } from './InlineError'
import { PendingNotice } from './PendingNotice'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('InlineError', () => {
  it('stays in place as an alert and shows the message as plain text', () => {
    render(h(InlineError, { error: new Error('<img src=x onerror=alert(1)> boom') }))
    const alert = screen.getByRole('alert')
    expect(alert.textContent).toBe('<img src=x onerror=alert(1)> boom')
    expect(alert.querySelector('img')).toBeNull()
  })
  it('renders nothing without an error', () => {
    const { container } = render(h(InlineError, { error: null }))
    expect(container.textContent).toBe('')
  })
})

describe('PendingNotice', () => {
  it('appears after ~15 s of waiting and disappears when the write ends', () => {
    vi.useFakeTimers()
    const { rerender } = render(h(PendingNotice, { pending: true, enabled: true }))
    expect(screen.queryByRole('status')).toBeNull()
    act(() => { vi.advanceTimersByTime(14_000) })
    expect(screen.queryByRole('status')).toBeNull()
    act(() => { vi.advanceTimersByTime(1_500) })
    expect(screen.getByRole('status').textContent).toContain('claude.ai potrebbe chiederti di autorizzare')
    rerender(h(PendingNotice, { pending: false, enabled: true }))
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('never shows when disabled (local runtime)', () => {
    vi.useFakeTimers()
    render(h(PendingNotice, { pending: true, enabled: false }))
    act(() => { vi.advanceTimersByTime(60_000) })
    expect(screen.queryByRole('status')).toBeNull()
  })
})
