import { useMemo, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useForm, Controller } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { computeRiskCalc } from '@/lib/calculations'
import { RiskCalcFormSchema, type RiskCalcForm } from '@/lib/schema'
import { useAccounts } from '@/hooks/useDashboard'
import { useInstruments } from '@/hooks/useInstruments'
import { useUIStore, useLocale } from '@/stores/uiStore'
import { InstrumentCombobox } from '@/components/InstrumentCombobox'
import { cn, formatCurrency } from '@/lib/utils'
import type { TradeDirection, SetupGrade } from '@/lib/schema'

const GRADE_CONFIG: { grade: SetupGrade; label: string; risk: number; hint: string; cls: string }[] = [
  { grade: 'A+', label: 'A+', risk: 2.0,  hint: '1.5–2%',   cls: 'data-[on=true]:border-emerald-500 data-[on=true]:bg-emerald-500/10 data-[on=true]:text-emerald-400' },
  { grade: 'B',  label: 'B',  risk: 1.0,  hint: '0.5–1%',   cls: 'data-[on=true]:border-amber-500  data-[on=true]:bg-amber-500/10  data-[on=true]:text-amber-400'  },
  { grade: 'C',  label: 'C',  risk: 0.25, hint: '0.25%',    cls: 'data-[on=true]:border-orange-500 data-[on=true]:bg-orange-500/10 data-[on=true]:text-orange-400' },
]

const inputCls =
  'w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-ring'
const readonlyCls =
  'w-full rounded-md border border-input bg-muted/40 px-3 py-2 text-sm font-mono text-muted-foreground cursor-not-allowed'
const labelCls = 'text-sm font-medium block mb-1'
const errorCls = 'text-xs text-red-400 mt-1'

export default function RiskCalculator() {
  const navigate = useNavigate()
  const locale = useLocale()
  const activeAccountId = useUIStore((s) => s.activeAccountId)
  const { data: accounts = [] } = useAccounts()
  const { data: instruments = [] } = useInstruments(activeAccountId)

  const activeAccount = useMemo(
    () => accounts.find((a) => a.id === activeAccountId) ?? null,
    [accounts, activeAccountId],
  )

  const {
    register,
    control,
    watch,
    setValue,
    handleSubmit,
    formState: { errors, dirtyFields },
  } = useForm<RiskCalcForm>({
    resolver: zodResolver(RiskCalcFormSchema),
    defaultValues: {
      direction: 'Long',
      riskPct: 1,
    },
  })

  // Pre-fill balance from active account once it loads, unless user already edited it
  useEffect(() => {
    if (activeAccount && !dirtyFields.balanceOverride) {
      setValue('balanceOverride', activeAccount.balance)
    }
  }, [activeAccount, dirtyFields.balanceOverride, setValue])

  const [instrumentId, balanceOverride, setupGrade, riskPct, entry, sl, tp] = watch([
    'instrumentId',
    'balanceOverride',
    'setupGrade',
    'riskPct',
    'entry',
    'sl',
    'tp',
  ])

  const selectedInstrument = useMemo(
    () => instruments.find((i) => i.id === instrumentId) ?? null,
    [instruments, instrumentId],
  )

  const balance = (balanceOverride && balanceOverride > 0 ? balanceOverride : activeAccount?.balance) ?? 0
  const pipValue = selectedInstrument?.pipValue ?? 0

  const calc = useMemo(
    () =>
      computeRiskCalc({
        balance,
        riskPct: Number(riskPct) || 0,
        entry: Number(entry) || 0,
        sl: Number(sl) || 0,
        tp: Number(tp) || 0,
        pipValue,
      }),
    [balance, riskPct, entry, sl, tp, pipValue],
  )

  function onSubmit(data: RiskCalcForm) {
    const effectiveBalance = data.balanceOverride ?? activeAccount?.balance ?? 0
    navigate('/log-trade', {
      state: {
        prefill: {
          instrumentId: data.instrumentId,
          direction: data.direction,
          entryPrice: data.entry,
          sl: data.sl,
          tp: data.tp,
          size: calc.size > 0 ? parseFloat(calc.size.toFixed(4)) : undefined,
          riskPercent: data.riskPct,
          riskAmount: parseFloat(calc.riskDollars.toFixed(2)),
          rrRatio: calc.rr ? parseFloat(calc.rr.toFixed(2)) : undefined,
          leverage: selectedInstrument?.leverage,
          accountId: activeAccountId,
          balance: effectiveBalance,
          setupGrade: data.setupGrade,
        },
      },
    })
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="p-6 max-w-lg mx-auto space-y-4">
      <h2 className="text-2xl font-bold">Risk Calculator</h2>

      {/* Instrument + direction */}
      <div className="rounded-lg border bg-card p-6 space-y-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Strumento</p>

        <div>
          <label className={labelCls}>Strumento *</label>
          <Controller
            name="instrumentId"
            control={control}
            render={({ field }) => (
              <InstrumentCombobox
                instruments={instruments}
                value={field.value ?? ''}
                onChange={field.onChange}
              />
            )}
          />
          {errors.instrumentId && <p className={errorCls}>{errors.instrumentId.message}</p>}
        </div>

        {/* Readonly instrument details */}
        {selectedInstrument && (
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className={labelCls}>Pip Value</label>
              <input readOnly value={selectedInstrument.pipValue} className={readonlyCls} />
            </div>
            <div>
              <label className={labelCls}>Leva</label>
              <input readOnly value={selectedInstrument.leverage} className={readonlyCls} />
            </div>
            <div>
              <label className={labelCls}>Contratto</label>
              <input readOnly value={selectedInstrument.contractSize} className={readonlyCls} />
            </div>
          </div>
        )}

        {/* Direction */}
        <div>
          <label className={labelCls}>Direzione</label>
          <Controller
            name="direction"
            control={control}
            render={({ field }) => (
              <div className="flex gap-2">
                {(['Long', 'Short'] as TradeDirection[]).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => field.onChange(d)}
                    className={cn(
                      'flex-1 py-2 rounded-md text-sm font-medium border transition-colors',
                      field.value === d
                        ? d === 'Long'
                          ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40'
                          : 'bg-red-500/15 text-red-400 border-red-500/40'
                        : 'border-input text-muted-foreground hover:bg-muted/40',
                    )}
                  >
                    {d}
                  </button>
                ))}
              </div>
            )}
          />
        </div>
      </div>

      {/* Account + risk params */}
      <div className="rounded-lg border bg-card p-6 space-y-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Parametri</p>

        <div>
          <label className={labelCls}>
            Balance
            {activeAccount && (
              <span className="ml-2 font-normal text-muted-foreground text-xs">
                da {activeAccount.name} — modifica per override
              </span>
            )}
          </label>
          <input
            type="number"
            step="any"
            {...register('balanceOverride')}
            placeholder="0"
            className={inputCls}
          />
        </div>

        {/* Grade selector — auto-fills Risk% */}
        <div>
          <label className={labelCls}>Voto setup</label>
          <Controller
            name="setupGrade"
            control={control}
            render={({ field }) => (
              <div className="grid grid-cols-3 gap-2">
                {GRADE_CONFIG.map(({ grade, label, risk, hint, cls }) => (
                  <button
                    key={grade}
                    type="button"
                    data-on={field.value === grade}
                    onClick={() => {
                      const next = field.value === grade ? undefined : grade
                      field.onChange(next)
                      setValue('riskPct', next ? risk : 1, { shouldDirty: true })
                    }}
                    className={cn(
                      'flex flex-col items-center py-2 rounded-md border border-input text-muted-foreground text-sm transition-colors hover:bg-accent',
                      cls,
                    )}
                  >
                    <span className="font-bold font-mono">{label}</span>
                    <span className="text-[11px] opacity-75">{hint}</span>
                  </button>
                ))}
              </div>
            )}
          />
        </div>

        <div>
          <label className={labelCls}>
            Risk (%)
            {setupGrade && (
              <span className="ml-2 font-normal text-xs text-muted-foreground">
                suggerito dal voto {setupGrade} — modifica per override
              </span>
            )}
          </label>
          <input
            type="number"
            step="0.1"
            min="0.1"
            max="10"
            {...register('riskPct')}
            className={cn(inputCls, errors.riskPct && 'border-red-500/50')}
          />
          {errors.riskPct && <p className={errorCls}>{errors.riskPct.message}</p>}
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className={labelCls}>Entry *</label>
            <input
              type="number"
              step="any"
              {...register('entry')}
              placeholder="0.00"
              className={cn(inputCls, errors.entry && 'border-red-500/50')}
            />
            {errors.entry && <p className={errorCls}>{errors.entry.message}</p>}
          </div>
          <div>
            <label className={labelCls}>Stop Loss *</label>
            <input
              type="number"
              step="any"
              {...register('sl')}
              placeholder="0.00"
              className={cn(inputCls, errors.sl && 'border-red-500/50')}
            />
            {errors.sl && <p className={errorCls}>{errors.sl.message}</p>}
          </div>
          <div>
            <label className={labelCls}>Take Profit</label>
            <input
              type="number"
              step="any"
              {...register('tp')}
              placeholder="0.00"
              className={inputCls}
            />
          </div>
        </div>
      </div>

      {/* Results */}
      <div className="rounded-lg border bg-card p-6 space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">Risultati</p>
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">Risk Amount</span>
          <span className="font-mono font-semibold">
            {balance > 0
              ? formatCurrency(calc.riskDollars, activeAccount?.currency ?? 'USD', locale)
              : '—'}
          </span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">Position Size (lotti)</span>
          <span className="font-mono font-semibold">
            {calc.size > 0 ? (
              calc.size.toFixed(4)
            ) : !selectedInstrument ? (
              <span className="text-amber-400 text-xs">seleziona strumento</span>
            ) : (
              '—'
            )}
          </span>
        </div>
        <div className="flex justify-between text-sm">
          <span className={cn('text-muted-foreground', !calc.isRiskValid && 'text-amber-400')}>
            Risk %{!calc.isRiskValid && ' ⚠ sopra 2%'}
          </span>
          <span className={cn('font-mono font-semibold', !calc.isRiskValid && 'text-amber-400')}>
            {balance > 0 ? `${Number(riskPct).toFixed(1)}%` : '—'}
          </span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">R:R Ratio</span>
          <span className="font-mono font-semibold">
            {calc.rr != null ? `${calc.rr.toFixed(2)}R` : '—'}
          </span>
        </div>
        {selectedInstrument?.atr14 && (
          <div className="flex justify-between text-sm border-t border-border pt-2 mt-1">
            <span className="text-muted-foreground">ATR14</span>
            <span className="font-mono text-muted-foreground">{selectedInstrument.atr14}</span>
          </div>
        )}
      </div>

      <button
        type="submit"
        className="w-full rounded-md bg-primary text-primary-foreground py-2.5 text-sm font-medium hover:opacity-90 transition-opacity"
      >
        Registra Trade →
      </button>
    </form>
  )
}
