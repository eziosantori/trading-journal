import type { Trade, PartialClose, CloseTradeRequest } from './schema'

/** Lots still open: size minus what the partial closes already took. */
export function remainingSize(trade: Pick<Trade, 'size' | 'partialCloses'>): number {
  const closed = trade.partialCloses.reduce((s, p) => s + p.size, 0)
  return parseFloat((trade.size - closed).toFixed(6))
}

export type CloseInput = { exitPrice: number; size: number; pnl: number }

export type PrepareCloseResult =
  | { ok: true; request: CloseTradeRequest }
  | { ok: false; reason: 'invalid_history' | 'already_closed' | 'changed' | 'too_large'; message: string }

/** True when the history the user was looking at is not the one stored now. */
export function tradeChanged(
  seen: Pick<Trade, 'size' | 'status' | 'partialCloses'>,
  fresh: Pick<Trade, 'size' | 'status' | 'partialCloses'>,
): boolean {
  return (
    seen.size !== fresh.size ||
    seen.status !== fresh.status ||
    JSON.stringify(seen.partialCloses) !== JSON.stringify(fresh.partialCloses)
  )
}

/**
 * Builds the close request from a trade RE-READ just now (never from the cached one), refusing
 * to save when it differs from what the user saw: the partial-closes history is rewritten as a
 * whole, so a stale copy would erase closes made elsewhere.
 * `calcPnl(size, exitPrice)` is the P&L of this close.
 */
export function prepareClose(
  seen: Trade,
  fresh: Trade,
  input: { exitPrice: number; size: number },
  calcPnl: (size: number, exitPrice: number) => number,
  now: Date = new Date(),
): PrepareCloseResult {
  if (fresh.partialClosesInvalid) {
    return {
      ok: false,
      reason: 'invalid_history',
      message: 'Lo storico delle chiusure parziali non è leggibile: non lo sovrascrivo. Correggilo su Notion. Non è stato salvato nulla.',
    }
  }
  if (fresh.status === 'Closed') {
    return { ok: false, reason: 'already_closed', message: 'Il trade risulta già chiuso. Non è stato salvato nulla.' }
  }
  if (tradeChanged(seen, fresh)) {
    return {
      ok: false,
      reason: 'changed',
      message: 'Il trade è cambiato dopo che lo hai aperto (altre chiusure registrate). Ho aggiornato i dati: ricontrolla lotti e prezzo e riprova. Non è stato salvato nulla.',
    }
  }
  const remaining = remainingSize(fresh)
  if (input.size > remaining + 0.00001) {
    return { ok: false, reason: 'too_large', message: `Supera i lotti rimanenti (${remaining}). Non è stato salvato nulla.` }
  }
  const pnl = calcPnl(input.size, input.exitPrice)
  const isFinalClose = Math.abs(input.size - remaining) < 0.00001
  const entry: PartialClose = { date: now.toISOString(), size: input.size, exitPrice: input.exitPrice, pnl }
  const history = [...fresh.partialCloses, entry]
  return {
    ok: true,
    request: {
      exitPrice: input.exitPrice,
      size: input.size,
      pnl: isFinalClose ? history.reduce((s, p) => s + p.pnl, 0) : pnl,
      isFinalClose,
      partialCloses: history,
    },
  }
}
