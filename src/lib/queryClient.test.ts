// @vitest-environment jsdom
import { createElement as h } from 'react'
import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import { QueryClientProvider, useMutation } from '@tanstack/react-query'
import { createQueryClient } from './queryClient'
import { useToastStore } from './toastStore'
import Toaster from '@/components/Toaster'

function Harness({ message }: { message: string }) {
  const m = useMutation({ mutationFn: async () => { throw new Error(message) } })
  return h('button', { onClick: () => m.mutate() }, 'save')
}

describe('failed mutations', () => {
  beforeEach(() => useToastStore.setState({ toasts: [] }))

  it('shows the error message as plain text in an alert and can be dismissed', async () => {
    const msg = '<img src=x onerror=alert(1)> API 500: boom'
    render(
      h(QueryClientProvider, { client: createQueryClient() }, h(Harness, { message: msg }), h(Toaster)),
    )
    fireEvent.click(screen.getByText('save'))
    const alert = await waitFor(() => screen.getByRole('alert'))
    expect(alert.textContent).toContain(msg)
    expect(alert.querySelector('img')).toBeNull()
    fireEvent.click(screen.getByLabelText('Chiudi'))
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
