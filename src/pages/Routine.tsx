import { useEffect, useRef, useState, useMemo } from 'react'
import {
  Sun, Moon, Flame, AlertTriangle, ShieldCheck, ShieldAlert,
  Check, LineChart, Save, Clock, Pencil, X,
} from 'lucide-react'
import { useTodayRoutine, useUpdateRoutine, useRecentRoutines } from '@/hooks/useRoutine'
import { useQueryClient } from '@tanstack/react-query'
import { tradeGuardStatus, isRoutineDateStale, type GuardStatus } from '@/lib/routine'
import { localDateString } from '@/lib/stats'
import { pushErrorToast } from '@/lib/toastStore'
import { InlineError } from '@/components/InlineError'
import { PendingNotice } from '@/components/PendingNotice'
import { useLocale } from '@/stores/uiStore'
import { cn } from '@/lib/utils'
import { Skeleton } from '@/components/ui/skeleton'
import type { DailyRoutine, Emotion, MarketBias, UpdateRoutine } from '@/lib/schema'

const EMOTIONS: Emotion[] = ['Calm', 'Confident', 'Neutral', 'Uncertain', 'Rushed', 'Frustrated']

const BIASES: { value: MarketBias; label: string; cls: string }[] = [
  { value: 'Bullish', label: '▲ Bullish', cls: 'data-[on=true]:border-emerald-500 data-[on=true]:bg-emerald-500/10 data-[on=true]:text-emerald-400' },
  { value: 'Neutral', label: '▬ Neutral', cls: 'data-[on=true]:border-muted-foreground data-[on=true]:bg-muted data-[on=true]:text-foreground' },
  { value: 'Bearish', label: '▼ Bearish', cls: 'data-[on=true]:border-red-500 data-[on=true]:bg-red-500/10 data-[on=true]:text-red-400' },
]

const guardStyles: Record<GuardStatus, { ring: string; text: string; label: string; Icon: typeof ShieldCheck }> = {
  ok: { ring: 'border-emerald-500/40 bg-emerald-500/5', text: 'text-emerald-400', label: 'Sotto controllo', Icon: ShieldCheck },
  warning: { ring: 'border-amber-500/40 bg-amber-500/5', text: 'text-amber-400', label: 'Ultimo trade consentito', Icon: ShieldAlert },
  exceeded: { ring: 'border-red-500/50 bg-red-500/10', text: 'text-red-400', label: 'Limite superato — STOP', Icon: AlertTriangle },
}

const EMOTION_COLORS: Record<Emotion, string> = {
  Calm: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  Confident: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  Neutral: 'bg-muted text-muted-foreground border-border',
  Uncertain: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  Rushed: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
  Frustrated: 'bg-red-500/15 text-red-300 border-red-500/30',
}

export default function Routine() {
  const locale = useLocale()
  const { data, isLoading } = useTodayRoutine()
  const update = useUpdateRoutine()
  const queryClient = useQueryClient()
  const [activeTab, setActiveTab] = useState<'today' | 'history'>('today')

  const date = data?.date ?? localDateString()
  const routine = data?.routine ?? null
  const tradesToday = data?.tradesToday ?? 0
  const limit = data?.dailyTradeLimit ?? 3
  const streak = data?.streak ?? 0
  const guard = tradeGuardStatus(tradesToday, limit)
  const g = guardStyles[guard]

  const [note, setNote] = useState('')
  useEffect(() => { setNote(routine?.dailyNote ?? '') }, [routine?.dailyNote])

  const [eveningNote, setEveningNote] = useState('')
  useEffect(() => { setEveningNote(routine?.eveningNote ?? '') }, [routine?.eveningNote])

  const [scenarios, setScenarios] = useState({ a: '', b: '', c: '' })
  useEffect(() => {
    setScenarios({
      a: routine?.marketScenarioA ?? '',
      b: routine?.marketScenarioB ?? '',
      c: routine?.marketScenarioC ?? '',
    })
  }, [routine?.marketScenarioA, routine?.marketScenarioB, routine?.marketScenarioC])

  const isDirty = useMemo(() => {
    if (!routine && !note && !eveningNote && !scenarios.a && !scenarios.b && !scenarios.c) return false
    return (
      note !== (routine?.dailyNote ?? '') ||
      eveningNote !== (routine?.eveningNote ?? '') ||
      scenarios.a !== (routine?.marketScenarioA ?? '') ||
      scenarios.b !== (routine?.marketScenarioB ?? '') ||
      scenarios.c !== (routine?.marketScenarioC ?? '')
    )
  }, [note, eveningNote, scenarios, routine])

  const prettyDate = new Date(date + 'T00:00:00').toLocaleDateString(locale, {
    weekday: 'long', day: 'numeric', month: 'long',
  })

  // Never write on yesterday's page left open past midnight: re-read instead.
  function write(patch: UpdateRoutine) {
    if (isRoutineDateStale(data?.date, localDateString())) {
      pushErrorToast('Il giorno è cambiato: ricarico la routine. Non è stato salvato nulla.')
      void queryClient.invalidateQueries({ queryKey: ['routine'] })
      return
    }
    update.mutate(patch)
  }

  function toggleMorning() { write({ date, morningReviewDone: !routine?.morningReviewDone }) }
  function toggleEvening() { write({ date, eveningJournalDone: !routine?.eveningJournalDone }) }
  function setEmotion(e: Emotion) { write({ date, emotionAvg: e }) }
  function setBias(b: MarketBias) { write({ date, marketBias: b }) }

  function saveAll() {
    const patch: UpdateRoutine = { date }
    if (note !== (routine?.dailyNote ?? '')) patch.dailyNote = note
    if (eveningNote !== (routine?.eveningNote ?? '')) patch.eveningNote = eveningNote
    if (scenarios.a !== (routine?.marketScenarioA ?? '')) patch.marketScenarioA = scenarios.a
    if (scenarios.b !== (routine?.marketScenarioB ?? '')) patch.marketScenarioB = scenarios.b
    if (scenarios.c !== (routine?.marketScenarioC ?? '')) patch.marketScenarioC = scenarios.c
    write(patch)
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
      {/* Header + tabs */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold">Daily Routine</h2>
          <p className="text-sm text-muted-foreground capitalize">{prettyDate}</p>
        </div>
        <div className="flex gap-1 rounded-lg border bg-muted/30 p-1 flex-shrink-0">
          <TabButton active={activeTab === 'today'} onClick={() => setActiveTab('today')}>Oggi</TabButton>
          <TabButton active={activeTab === 'history'} onClick={() => setActiveTab('history')}>
            <Clock size={13} className="inline-block mr-1 -mt-px" />
            Ultimi 7 giorni
          </TabButton>
        </div>
      </div>

      {activeTab === 'today' ? (
        <>
          {/* Anti-overtrading guardrail */}
          <div className={cn('rounded-lg border p-5 flex items-center justify-between', g.ring)}>
            <div className="flex items-center gap-3">
              <g.Icon className={g.text} size={28} />
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Trade oggi</p>
                <p className={cn('text-sm font-medium', g.text)}>{g.label}</p>
              </div>
            </div>
            <div className="text-right">
              <span className={cn('text-3xl font-bold font-mono tabular-nums', g.text)}>{tradesToday}</span>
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

          {/* Evening reflection */}
          {(routine?.eveningJournalDone || eveningNote) && (
            <div className="rounded-lg border border-blue-500/20 bg-blue-500/5 p-4">
              <div className="flex items-center gap-2 mb-2">
                <Moon size={15} className="text-blue-400" />
                <p className="text-sm font-medium text-blue-300">Riflessione serale</p>
              </div>
              <AutoTextarea
                value={eveningNote}
                onChange={setEveningNote}
                minRows={4}
                placeholder={`Come è andata la giornata?\nHo rispettato il piano? Ho usato il sizing corretto?\nCosa mi porto dietro per domani?`}
              />
            </div>
          )}

          {/* Market context */}
          <div className="rounded-lg border bg-card p-4 space-y-4">
            <div className="flex items-center gap-2">
              <LineChart size={18} className="text-muted-foreground" />
              <p className="text-sm font-medium">Contesto di Mercato — SP500</p>
            </div>

            <div>
              <p className="text-xs text-muted-foreground mb-2">Bias del giorno</p>
              <div className="grid grid-cols-3 gap-2">
                {BIASES.map((b) => (
                  <button
                    key={b.value}
                    type="button"
                    data-on={routine?.marketBias === b.value}
                    onClick={() => setBias(b.value)}
                    disabled={update.isPending}
                    className={cn(
                      'px-3 py-2 rounded-md text-sm font-medium border border-input text-muted-foreground transition-colors hover:bg-accent',
                      b.cls,
                    )}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">Scenari — come potrebbe muoversi il mercato</p>
              {(['a', 'b', 'c'] as const).map((key) => (
                <div key={key} className="flex gap-2">
                  <span className="mt-2 text-sm font-mono font-bold text-muted-foreground w-5 flex-shrink-0">
                    {key.toUpperCase()})
                  </span>
                  <AutoTextarea
                    value={scenarios[key]}
                    onChange={(v) => setScenarios((s) => ({ ...s, [key]: v }))}
                    minRows={2}
                    placeholder={
                      key === 'a' ? 'Scenario base: cosa mi aspetto'
                        : key === 'b' ? 'Scenario alternativo'
                          : 'Scenario di rischio (opzionale)'
                    }
                    className="flex-1"
                  />
                </div>
              ))}
            </div>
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
                  disabled={update.isPending}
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
            <AutoTextarea
              value={note}
              onChange={setNote}
              placeholder="Appunti della giornata, osservazioni di mercato, idee..."
            />
          </div>

          <InlineError error={update.error} />
          <PendingNotice pending={update.isPending} />

          {/* Save bar */}
          <div
            className={cn(
              'flex items-center justify-between rounded-lg border p-3 transition-all duration-200',
              isDirty
                ? 'border-primary/40 bg-primary/5 opacity-100'
                : 'border-transparent bg-transparent opacity-0 pointer-events-none',
            )}
          >
            <p className="text-sm text-muted-foreground">Modifiche non salvate</p>
            <button
              type="button"
              onClick={saveAll}
              disabled={update.isPending || !isDirty}
              className="flex items-center gap-2 px-4 py-2 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-60 transition-colors"
            >
              <Save size={15} />
              {update.isPending ? 'Salvataggio…' : 'Salva modifiche'}
            </button>
          </div>
        </>
      ) : (
        <HistoryTab locale={locale} />
      )}
    </div>
  )
}

function HistoryTab({ locale }: { locale: string | undefined }) {
  const { data: routines, isLoading } = useRecentRoutines(7)

  if (isLoading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-28 w-full" />
        ))}
      </div>
    )
  }

  if (!routines?.length) {
    return (
      <div className="rounded-lg border bg-card p-8 text-center text-muted-foreground text-sm">
        Nessuna routine registrata negli ultimi 7 giorni.
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {routines.map((r) => (
        <HistoryCard key={r.id} routine={r} locale={locale} />
      ))}
    </div>
  )
}

function HistoryCard({ routine: r, locale }: { routine: DailyRoutine; locale: string | undefined }) {
  const update = useUpdateRoutine()
  const [isEditing, setIsEditing] = useState(false)
  const [note, setNote] = useState(r.dailyNote ?? '')
  const [eveningNote, setEveningNote] = useState(r.eveningNote ?? '')
  const [eveningDone, setEveningDone] = useState(r.eveningJournalDone)

  const prettyDate = new Date(r.date + 'T00:00:00').toLocaleDateString(locale, {
    weekday: 'long', day: 'numeric', month: 'long',
  })

  function startEdit() {
    setNote(r.dailyNote ?? '')
    setEveningNote(r.eveningNote ?? '')
    setEveningDone(r.eveningJournalDone)
    setIsEditing(true)
  }

  function cancelEdit() {
    setIsEditing(false)
  }

  function save() {
    const patch: UpdateRoutine = { date: r.date }
    if (note !== (r.dailyNote ?? '')) patch.dailyNote = note
    if (eveningNote !== (r.eveningNote ?? '')) patch.eveningNote = eveningNote
    if (eveningDone !== r.eveningJournalDone) patch.eveningJournalDone = eveningDone
    update.mutate(patch, { onSuccess: () => setIsEditing(false) })
  }

  return (
    <div className={cn('rounded-lg border bg-card p-4 space-y-3', isEditing && 'border-primary/30')}>
      {/* Date + badges row */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <p className="text-sm font-semibold capitalize">{prettyDate}</p>
        <div className="flex items-center gap-2 flex-wrap">
          {r.emotionAvg && (
            <span className={cn('text-xs px-2 py-0.5 rounded-full border font-medium', EMOTION_COLORS[r.emotionAvg])}>
              {r.emotionAvg}
            </span>
          )}
          {r.marketBias && (
            <span className={cn(
              'text-xs px-2 py-0.5 rounded-full border font-medium',
              r.marketBias === 'Bullish' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                : r.marketBias === 'Bearish' ? 'bg-red-500/10 text-red-400 border-red-500/30'
                  : 'bg-muted text-muted-foreground border-border',
            )}>
              {r.marketBias === 'Bullish' ? '▲' : r.marketBias === 'Bearish' ? '▼' : '▬'} {r.marketBias}
            </span>
          )}
          <div className="flex items-center gap-1">
            <DoneChip done={r.morningReviewDone} icon={Sun} label="Mattina" />
            <DoneChip done={r.eveningJournalDone} icon={Moon} label="Serale" />
          </div>
          {!isEditing && (
            <button
              type="button"
              onClick={startEdit}
              className="p-1 rounded hover:bg-accent text-muted-foreground hover:text-foreground transition-colors"
              title="Modifica note"
            >
              <Pencil size={13} />
            </button>
          )}
        </div>
      </div>

      {isEditing ? (
        <div className="space-y-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">Nota</p>
            <AutoTextarea
              value={note}
              onChange={setNote}
              minRows={3}
              placeholder="Appunti della giornata, osservazioni di mercato, idee..."
            />
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-blue-400">Serale</p>
              <button
                type="button"
                onClick={() => setEveningDone((v) => !v)}
                className={cn(
                  'flex items-center gap-1.5 text-xs px-2 py-1 rounded border transition-colors',
                  eveningDone
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
                    : 'border-input text-muted-foreground hover:bg-accent',
                )}
              >
                <Moon size={12} />
                {eveningDone ? 'Journal fatto ✓' : 'Segna come fatto'}
              </button>
            </div>
            <AutoTextarea
              value={eveningNote}
              onChange={setEveningNote}
              minRows={3}
              placeholder={`Come è andata la giornata?\nHo rispettato il piano?`}
              className="border-blue-500/20 focus:ring-blue-500/30"
            />
          </div>
          <div className="flex gap-2 justify-end">
            <button
              type="button"
              onClick={cancelEdit}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-input text-sm text-muted-foreground hover:bg-accent transition-colors"
            >
              <X size={13} />
              Annulla
            </button>
            <button
              type="button"
              onClick={save}
              disabled={update.isPending}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-60 transition-colors"
            >
              <Save size={13} />
              {update.isPending ? 'Salvataggio…' : 'Salva'}
            </button>
          </div>
          <InlineError error={update.error} />
          <PendingNotice pending={update.isPending} />
        </div>
      ) : (
        (r.dailyNote || r.eveningNote) ? (
          <div className="space-y-2">
            {r.dailyNote && <NoteBlock label="Nota" text={r.dailyNote} />}
            {r.eveningNote && <NoteBlock label="Serale" text={r.eveningNote} accent="blue" />}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground italic">Nessuna nota — clicca la matita per aggiungere</p>
        )
      )}
    </div>
  )
}

function NoteBlock({ label, text, accent }: { label: string; text: string; accent?: 'blue' }) {
  const [expanded, setExpanded] = useState(false)
  const isLong = text.length > 180
  const displayed = !isLong || expanded ? text : text.slice(0, 180) + '…'

  return (
    <div className={cn('rounded-md p-3', accent === 'blue' ? 'bg-blue-500/5 border border-blue-500/15' : 'bg-muted/40')}>
      <p className={cn('text-xs font-semibold uppercase tracking-wider mb-1', accent === 'blue' ? 'text-blue-400' : 'text-muted-foreground')}>
        {label}
      </p>
      <p className="text-sm whitespace-pre-wrap leading-relaxed">{displayed}</p>
      {isLong && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="text-xs text-muted-foreground hover:text-foreground mt-1 underline-offset-2 hover:underline"
        >
          {expanded ? 'Mostra meno' : 'Mostra tutto'}
        </button>
      )}
    </div>
  )
}

function DoneChip({ done, icon: Icon, label }: { done: boolean; icon: typeof Sun; label: string }) {
  return (
    <span
      title={label}
      className={cn(
        'flex items-center gap-1 text-xs px-1.5 py-0.5 rounded border',
        done ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400' : 'border-input text-muted-foreground',
      )}
    >
      <Icon size={11} />
    </span>
  )
}

function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'px-3 py-1.5 rounded-md text-sm font-medium transition-colors',
        active ? 'bg-background text-foreground shadow-sm border border-border' : 'text-muted-foreground hover:text-foreground',
      )}
    >
      {children}
    </button>
  )
}

interface AutoTextareaProps {
  value: string
  onChange: (v: string) => void
  placeholder?: string
  minRows?: number
  className?: string
}

function AutoTextarea({ value, onChange, placeholder, minRows = 3, className }: AutoTextareaProps) {
  const ref = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [value])

  return (
    <textarea
      ref={ref}
      value={value}
      rows={minRows}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className={cn(
        'w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring resize-none overflow-hidden',
        className,
      )}
    />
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
