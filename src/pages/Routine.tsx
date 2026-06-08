import { useEffect, useState } from 'react'
import { Sun, Moon, Flame, AlertTriangle, ShieldCheck, ShieldAlert, Check } from 'lucide-react'
import { useTodayRoutine, useUpdateRoutine } from '@/hooks/useRoutine'
import { tradeGuardStatus, type GuardStatus } from '@/lib/routine'
import { useLocale } from '@/stores/uiStore'
import { cn } from '@/lib/utils'
import { Skeleton } from '@/components/ui/skeleton'
import type { Emotion } from '@/lib/schema'

const EMOTIONS: Emotion[] = ['Calm', 'Confident', 'Neutral', 'Uncertain', 'Rushed', 'Frustrated']

const guardStyles: Record<GuardStatus, { ring: string; text: string; label: string; Icon: typeof ShieldCheck }> = {
  ok: { ring: 'border-emerald-500/40 bg-emerald-500/5', text: 'text-emerald-400', label: 'Sotto controllo', Icon: ShieldCheck },
  warning: { ring: 'border-amber-500/40 bg-amber-500/5', text: 'text-amber-400', label: 'Ultimo trade consentito', Icon: ShieldAlert },
  exceeded: { ring: 'border-red-500/50 bg-red-500/10', text: 'text-red-400', label: 'Limite superato — STOP', Icon: AlertTriangle },
}

export default function Routine() {
  const locale = useLocale()
  const { data, isLoading } = useTodayRoutine()
  const update = useUpdateRoutine()

  const date = data?.date ?? new Date().toISOString().split('T')[0]
  const routine = data?.routine ?? null
  const tradesToday = data?.tradesToday ?? 0
  const limit = data?.dailyTradeLimit ?? 3
  const streak = data?.streak ?? 0
  const guard = tradeGuardStatus(tradesToday, limit)
  const g = guardStyles[guard]

  const [note, setNote] = useState('')
  useEffect(() => {
    setNote(routine?.dailyNote ?? '')
  }, [routine?.dailyNote])

  const prettyDate = new Date(date + 'T00:00:00').toLocaleDateString(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })

  function toggleMorning() {
    update.mutate({ date, morningReviewDone: !routine?.morningReviewDone })
  }
  function toggleEvening() {
    update.mutate({ date, eveningJournalDone: !routine?.eveningJournalDone })
  }
  function setEmotion(e: Emotion) {
    update.mutate({ date, emotionAvg: e })
  }
  function saveNote() {
    if (note !== (routine?.dailyNote ?? '')) update.mutate({ date, dailyNote: note })
  }

  if (isLoading) {
    return (
      <div className="p-6 space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    )
  }

  return (
    <div className="p-6 max-w-3xl mx-auto space-y-6">
      <div>
        <h2 className="text-2xl font-bold">Daily Routine</h2>
        <p className="text-sm text-muted-foreground capitalize">{prettyDate}</p>
      </div>

      {/* Anti-overtrading guardrail */}
      <div className={cn('rounded-lg border p-5 flex items-center justify-between', g.ring)}>
        <div className="flex items-center gap-3">
          <g.Icon className={g.text} size={28} />
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Trade oggi
            </p>
            <p className={cn('text-sm font-medium', g.text)}>{g.label}</p>
          </div>
        </div>
        <div className="text-right">
          <span className={cn('text-3xl font-bold font-mono tabular-nums', g.text)}>
            {tradesToday}
          </span>
          <span className="text-2xl font-mono text-muted-foreground"> / {limit}</span>
        </div>
      </div>

      {/* Streak */}
      <div className="rounded-lg border bg-card p-4 flex items-center gap-3">
        <Flame className={streak > 0 ? 'text-amber-400' : 'text-muted-foreground'} size={24} />
        <div>
          <span className="text-2xl font-bold font-mono tabular-nums">{streak}</span>
          <span className="text-sm text-muted-foreground ml-2">
            {streak === 1 ? 'giorno' : 'giorni'} di routine completa
          </span>
        </div>
      </div>

      {/* Morning / Evening checklist */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <RoutineToggle
          icon={Sun}
          label="Review mattutina"
          sub={routine?.morningReviewTime ? `Fatta alle ${routine.morningReviewTime}` : 'Analisi pre-mercato'}
          done={routine?.morningReviewDone ?? false}
          onToggle={toggleMorning}
          disabled={update.isPending}
        />
        <RoutineToggle
          icon={Moon}
          label="Journal serale"
          sub="Riflessione di fine giornata"
          done={routine?.eveningJournalDone ?? false}
          onToggle={toggleEvening}
          disabled={update.isPending}
        />
      </div>

      {/* Emotion */}
      <div className="rounded-lg border bg-card p-4">
        <p className="text-sm font-medium mb-3">Stato emotivo prevalente</p>
        <div className="flex flex-wrap gap-2">
          {EMOTIONS.map((e) => (
            <button
              key={e}
              type="button"
              onClick={() => setEmotion(e)}
              className={cn(
                'px-3 py-1.5 rounded-md text-sm border transition-colors',
                routine?.emotionAvg === e
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-input hover:bg-accent',
              )}
            >
              {e}
            </button>
          ))}
        </div>
      </div>

      {/* Daily note */}
      <div className="rounded-lg border bg-card p-4">
        <p className="text-sm font-medium mb-2">Nota del giorno</p>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          onBlur={saveNote}
          rows={3}
          placeholder="Come è andata la giornata? Cosa hai imparato?"
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring resize-none"
        />
      </div>
    </div>
  )
}

interface ToggleProps {
  icon: typeof Sun
  label: string
  sub: string
  done: boolean
  onToggle: () => void
  disabled?: boolean
}

function RoutineToggle({ icon: Icon, label, sub, done, onToggle, disabled }: ToggleProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={disabled}
      className={cn(
        'rounded-lg border p-4 flex items-center gap-3 text-left transition-colors disabled:opacity-60',
        done ? 'border-emerald-500/40 bg-emerald-500/5' : 'border-input bg-card hover:bg-accent',
      )}
    >
      <Icon size={20} className={done ? 'text-emerald-400' : 'text-muted-foreground'} />
      <div className="flex-1">
        <p className="text-sm font-medium">{label}</p>
        <p className="text-xs text-muted-foreground">{sub}</p>
      </div>
      <div
        className={cn(
          'h-6 w-6 rounded-full border flex items-center justify-center flex-shrink-0',
          done ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-input',
        )}
      >
        {done && <Check size={14} />}
      </div>
    </button>
  )
}
