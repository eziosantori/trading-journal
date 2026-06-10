import {
  Sun,
  Clock,
  Target,
  Brain,
  TrendingUp,
  CalendarClock,
  RefreshCw,
  Star,
  AlertCircle,
  Eye,
  EyeOff,
  BookOpen,
} from 'lucide-react'
import { cn } from '@/lib/utils'

interface SectionProps {
  icon: typeof Sun
  title: string
  subtitle: string
  children: React.ReactNode
}

function Section({ icon: Icon, title, subtitle, children }: SectionProps) {
  return (
    <div className="rounded-lg border bg-card overflow-hidden">
      <div className="px-5 py-4 border-b bg-muted/30 flex items-start gap-3">
        <Icon size={20} className="text-muted-foreground mt-0.5 flex-shrink-0" />
        <div>
          <p className="font-semibold text-sm">{title}</p>
          <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>
        </div>
      </div>
      <div className="p-5 space-y-4">{children}</div>
    </div>
  )
}

interface BlockProps {
  label: string
  children: React.ReactNode
  accent?: 'default' | 'green' | 'amber' | 'red' | 'blue'
}

function Block({ label, children, accent = 'default' }: BlockProps) {
  const border = {
    default: 'border-l-border',
    green: 'border-l-emerald-500',
    amber: 'border-l-amber-500',
    red: 'border-l-red-500',
    blue: 'border-l-blue-500',
  }[accent]

  return (
    <div className={cn('border-l-2 pl-4 space-y-1', border)}>
      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
      <div className="text-sm text-foreground/90 space-y-1">{children}</div>
    </div>
  )
}

interface GradeBadgeProps {
  grade: 'A+' | 'B' | 'C'
  risk: string
  description: string
}

function GradeBadge({ grade, risk, description }: GradeBadgeProps) {
  const styles = {
    'A+': 'border-emerald-500/50 bg-emerald-500/10 text-emerald-400',
    B: 'border-amber-500/50 bg-amber-500/10 text-amber-400',
    C: 'border-orange-500/50 bg-orange-500/10 text-orange-400',
  }[grade]

  return (
    <div className="flex items-start gap-3 p-3 rounded-md border bg-muted/20">
      <span
        className={cn(
          'min-w-[2.5rem] text-center font-bold text-sm px-2 py-1 rounded border font-mono',
          styles,
        )}
      >
        {grade}
      </span>
      <div>
        <p className="text-sm font-medium">
          Rischio: <span className="font-mono">{risk}</span>
        </p>
        <p className="text-xs text-muted-foreground mt-0.5">{description}</p>
      </div>
    </div>
  )
}

interface RuleItemProps {
  children: React.ReactNode
  icon?: typeof Star
  variant?: 'normal' | 'warning' | 'positive'
}

function RuleItem({ children, icon: Icon, variant = 'normal' }: RuleItemProps) {
  const iconColor =
    variant === 'warning'
      ? 'text-amber-400'
      : variant === 'positive'
        ? 'text-emerald-400'
        : 'text-muted-foreground'

  return (
    <div className="flex items-start gap-2.5">
      {Icon && <Icon size={14} className={cn('mt-0.5 flex-shrink-0', iconColor)} />}
      {!Icon && (
        <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-muted-foreground flex-shrink-0" />
      )}
      <p className="text-sm leading-relaxed">{children}</p>
    </div>
  )
}

export default function Playbook() {
  return (
    <div className="p-6 max-w-3xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-start gap-3">
        <BookOpen size={24} className="text-muted-foreground mt-1" />
        <div>
          <h2 className="text-2xl font-bold">Playbook</h2>
          <p className="text-sm text-muted-foreground">
            Protocolli SMB Capital adattati allo swing trading Daily (timeframe giornaliero · CET)
          </p>
        </div>
      </div>

      {/* 1. Routine mattutina */}
      <Section
        icon={Sun}
        title="1. Routine di Analisi e Preparazione"
        subtitle="Mattina CET · A mercati chiusi o prima dell'apertura americana"
      >
        <Block label="09:00 – 10:00 · Scan news e catalizzatori" accent="blue">
          <RuleItem>
            Cerca titoli/indici con notizie fresche che possano generare un <strong>Giorno 1</strong>{' '}
            o <strong>Giorno 2</strong> di un nuovo trend.
          </RuleItem>
          <RuleItem>Fonti: earning, macro data (CPI, NFP), eventi geopolitici rilevanti.</RuleItem>
        </Block>

        <Block label="Selezione e Watchlist" accent="default">
          <RuleItem>
            Seleziona <strong>3–5 setup</strong> con struttura chiara sul tuo Playbook (breakout,
            pullback, range).
          </RuleItem>
          <RuleItem>Non copiare liste altrui. Ogni setup deve essere tuo.</RuleItem>
        </Block>

        <Block label="Filtro Anti-Trappola · Analisi del Contesto" accent="amber">
          <RuleItem icon={TrendingUp} variant="positive">
            <strong>Valido:</strong> Breakout fresco (Giorno 2) con volumi in aumento
          </RuleItem>
          <RuleItem icon={AlertCircle} variant="warning">
            <strong>Trappola:</strong> Movimento esteso (Giorno 7+) lontano dalle medie con volumi
            calanti
          </RuleItem>
        </Block>

        <Block label="Grading del Setup" accent="green">
          <div className="space-y-2 mt-1">
            <GradeBadge
              grade="A+"
              risk="1.5% – 2%"
              description="Convergenza di catalizzatore forte, volume istituzionale e struttura grafica perfetta"
            />
            <GradeBadge
              grade="B"
              risk="0.5% – 1%"
              description="Struttura buona ma catalizzatore o volume non perfettamente allineati"
            />
            <GradeBadge
              grade="C"
              risk="0.25%"
              description="Strutture meno chiare o contesto di mercato incerto"
            />
          </div>
        </Block>
      </Section>

      {/* 2. Pianificazione operativa */}
      <Section
        icon={Clock}
        title="2. Pianificazione Operativa"
        subtitle="Pomeriggio CET · Prima dell'apertura Wall Street (15:30)"
      >
        <Block label="Piani If-Then (Se-Allora)" accent="blue">
          <RuleItem>
            Scrivi il piano per i top 3 setup. Esempio:{' '}
            <em className="text-muted-foreground">
              "Se NAS100 chiude sopra il massimo di ieri con volumi superiori alla media, allora
              entro long alla chiusura (o all'apertura del giorno dopo)."
            </em>
          </RuleItem>
          <RuleItem>
            Il piano va scritto prima che il mercato si muova — non durante o dopo.
          </RuleItem>
        </Block>

        <Block label="Dimensionamento Dinamico" accent="green">
          <RuleItem icon={Star} variant="positive">
            <strong>Setup A+:</strong> Rischio massimo (1.5–2% del capitale)
          </RuleItem>
          <RuleItem icon={Star} variant="normal">
            <strong>Setup B:</strong> Rischio medio (0.5–1%)
          </RuleItem>
          <RuleItem icon={AlertCircle} variant="warning">
            <strong>Setup C:</strong> Rischio minimo (0.25%) — o skip
          </RuleItem>
        </Block>

        <Block label="Calendario Economico · Filtro Volatilità" accent="red">
          <div className="flex items-start gap-2.5">
            <CalendarClock size={14} className="mt-0.5 flex-shrink-0 text-red-400" />
            <p className="text-sm leading-relaxed">
              Controlla il calendario economico <strong>prima di pianificare gli ingressi.</strong>{' '}
              Non aprire posizioni nelle <strong>2h precedenti</strong> un dato ad alto impatto: un
              buon setup può saltare lo stop per pura volatilità, a prescindere dalla qualità.
            </p>
          </div>
          <RuleItem icon={AlertCircle} variant="warning">
            <strong>Eventi ad alto impatto:</strong> CPI / inflazione, decisioni tassi (Fed, BCE),
            NFP, GDP, conferenze stampa delle banche centrali.
          </RuleItem>
          <RuleItem>
            Se il dato esce a mercato aperto su una posizione già attiva, lascia lavorare SL/TP — non
            chiudere in anticipo per paura.
          </RuleItem>
        </Block>

        <Block label="15:25 · 5 Minuti di Silenzio (Pre-Open)" accent="default">
          <RuleItem>
            Allontanati da ogni distrazione. Visualizza l'esecuzione del piano e rafforza
            l'intenzione.
          </RuleItem>
          <RuleItem>Non guardare chat, non leggere news. Solo il tuo piano.</RuleItem>
        </Block>
      </Section>

      {/* 3. Esecuzione e monitoraggio */}
      <Section
        icon={Target}
        title="3. Esecuzione e Monitoraggio"
        subtitle="Durante la sessione · Proteggi la tua psicologia"
      >
        <Block label="P&L Nascosto" accent="blue">
          <div className="flex items-start gap-2.5">
            <EyeOff size={14} className="mt-0.5 flex-shrink-0 text-muted-foreground" />
            <p className="text-sm leading-relaxed">
              Non guardare il P&L in € mentre la posizione è aperta. L'avversione alla perdita ti
              spingerebbe a chiudere troppo presto i vincitori.
            </p>
          </div>
          <div className="flex items-start gap-2.5">
            <Eye size={14} className="mt-0.5 flex-shrink-0 text-emerald-400" />
            <p className="text-sm leading-relaxed">
              Guarda solo la struttura del grafico e la distanza dallo stop.
            </p>
          </div>
        </Block>

        <Block label="Protocollo «Make It Stop Me Out»" accent="amber">
          <RuleItem>
            Una volta impostati SL e TP basati sull'analisi Daily, <strong>lascia che sia il mercato a decidere.</strong>
          </RuleItem>
          <RuleItem icon={AlertCircle} variant="warning">
            Non negoziare con il grafico nel mezzo della candela. Il piano è stato scritto a mente
            fredda — rispettalo.
          </RuleItem>
        </Block>

        <Block label="Evita il FOMO" accent="red">
          <RuleItem>
            Se perdi l'ingresso ideale, <strong>non rincorrere il prezzo.</strong>
          </RuleItem>
          <RuleItem>
            Il mercato è una <em>"macchina genera-opportunità"</em> — aspetta il prossimo pullback
            o un nuovo setup nel Playbook.
          </RuleItem>
        </Block>
      </Section>

      {/* 4. Revisione settimanale */}
      <Section
        icon={RefreshCw}
        title="4. Revisione e Consolidamento"
        subtitle="Settimanale / Mensile · Costruisci disciplina nel lungo periodo"
      >
        <Block label="Protocollo «Me lo sono detto»" accent="green">
          <RuleItem>
            Ogni sera (o fine settimana), verifica se hai rispettato la promessa fatta a te stesso:
          </RuleItem>
          <div className="mt-2 space-y-1 pl-2">
            {[
              'Ho rispettato lo stop loss?',
              'Ho seguito il piano If-Then?',
              'Ho evitato di fare overtrading?',
              'Ho usato il sizing corretto per il voto del setup?',
            ].map((q) => (
              <div key={q} className="flex items-center gap-2">
                <span className="h-4 w-4 rounded border border-muted-foreground/40 flex-shrink-0 text-[10px] flex items-center justify-center text-muted-foreground">
                  ?
                </span>
                <p className="text-sm">{q}</p>
              </div>
            ))}
          </div>
        </Block>

        <Block label="La Sfida dei 30 Giorni (Identità)" accent="blue">
          <RuleItem icon={Star} variant="positive">
            Se i risultati sono inconsistenti, scegli <strong>un solo setup specifico</strong> sul
            Daily (es. breakout di Giorno 2) e opera <em>esclusivamente</em> quello per un mese.
          </RuleItem>
          <RuleItem>
            Smetti di fare "window shopping" tra 30 strategie diverse. Diventa un esperto di una
            sola.
          </RuleItem>
        </Block>

        <Block label="Aggiornamento del Playbook" accent="default">
          <RuleItem>
            Documenta i trade vincenti e perdenti classificandoli per contesto (tipo di setup,
            voto, bias di mercato).
          </RuleItem>
          <RuleItem>
            L'obiettivo è affinare la capacità di filtrare i trade mediocri in futuro.
          </RuleItem>
        </Block>
      </Section>

      {/* Reminder card */}
      <div className="rounded-lg border border-muted-foreground/20 bg-muted/20 p-4 flex items-start gap-3">
        <Brain size={18} className="text-muted-foreground flex-shrink-0 mt-0.5" />
        <p className="text-sm text-muted-foreground leading-relaxed">
          <strong className="text-foreground">Principio fondamentale:</strong> Lo swing trader
          vince grazie alla disciplina nel lungo periodo e alla costruzione di un'identità chiara.
          La tecnica si affina, ma la psicologia è il vero edge.
        </p>
      </div>
    </div>
  )
}
