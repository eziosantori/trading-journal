# Inventario route → connettore Notion (MAPPING)

Inventario delle route del backend Hono (`server/routes/*.ts`) con l'operazione Notion che eseguono oggi,
il tool equivalente del connettore Notion di claude.ai e la destinazione nel runtime artifact.
Formati verificati: vedi [SPIKE.md](SPIKE.md). Piano dei task: [PLAN.md](PLAN.md).

**Conteggio:** 18 route in `server/routes/*.ts` (non 20 come da piano): accounts 4, instruments 4, rules 1,
routines 3, stats 1, trades 5. Oltre a queste, `GET /api/health` è definito in `server/app.ts` (nessuna chiamata Notion,
fuori da `server/routes/`): non è in tabella.

**Mappatura dei tool:** `databases.query` → `notion-query-data-sources` (mode `rows`) · `pages.retrieve` → `notion-fetch` ·
`pages.create` → `notion-create-pages` · `pages.update` → `notion-update-page`.

**Destinazione:** nel runtime artifact ogni route diventa logica nel frontend (repository di T3/T5 per le letture,
T8 per le scritture). Il backend non viene cancellato: resta per la build locale (decisione D3 in PLAN.md).
Nessuna route è "da eliminare" nel senso di rimozione del codice.

## Route

| route | metodo Notion oggi | tool del connettore | logica extra | destinazione | note |
|---|---|---|---|---|---|
| `GET /api/trades` (trades.ts) | `databases.query` su Trades: filtro `JournalId` relation (contains), `OpenDate` on_or_after `from`, on_or_before `to`; sort `OpenDate` desc | `notion-query-data-sources` (rows) | `mapPage` (vedi `server/notion/trades.ts`); `parsePartialCloses` (JSON in rich text) | frontend · T5 | Filtro relation oggi passa l'**ID**; il connettore vuole l'**URL completo** (SPIKE). Query param `instrument` accettato ma **ignorato** da `listTrades`. Nessuna paginazione (solo prima pagina da 100). |
| `GET /api/trades/:id` (trades.ts) | `pages.retrieve` | `notion-fetch` | `mapPage` sulla pagina | frontend · T5 | Formato `notion-fetch` diverso: proprietà dentro `<properties>` JSON, relazioni già array (parser `parse<Entità>Page`, T4). |
| `POST /api/trades` (trades.ts) | prima `pages.retrieve` sullo strumento (`getInstrument`, errore ignorato), poi `pages.create` su Trades | `notion-fetch` (strumento) + `notion-create-pages` | nome trade generato da simbolo + `openDate` in UTC (`SYM yymmdd-hhmm`); proprietà opzionali aggiunte solo se presenti; body **non validato** (cast diretto) | frontend · T8 | `InstrumentId` relation viene scritta anche se `instrumentId` è undefined (`[{ id: undefined }]`): da gestire nel mapper di scrittura. Formato date e multi-select: vedi SPIKE. |
| `PATCH /api/trades/:id` (trades.ts) | `pages.update` su Trades | `notion-update-page` (`update_properties`) | solo le proprietà non null/vuote (exitPrice, pnl, status, closeDate, lessonLearned, mistakes, notes); body **non validato** (cast a `UpdateTrade`) | frontend · T8 | `Mistakes` sovrascritto con array intero. Testi con escape markdown da verificare in round-trip (SPIKE, PartialCloses). |
| `POST /api/trades/:id/close` (trades.ts) | `pages.update` su Trades | `notion-update-page` | `PartialCloses` = `JSON.stringify` in rich text; se `isFinalClose`: Status Closed, PnL, ExitPrice, CloseDate = **ora del server** (ISO UTC); altrimenti Status Partial | frontend · T8 | Nel runtime artifact l'ora diventa quella del browser. Se `isFinalClose` ma `pnl`/`exitPrice` assenti, viene inviato `number: undefined`: validare prima. |
| `GET /api/accounts` (accounts.ts) | `databases.query` su Journals (DB `JOURNALS`), sort `Date` desc | `notion-query-data-sources` (rows) | `mapPage` (`server/notion/accounts.ts`) | frontend · T5 | Data source Journals verificato in SPIKE. |
| `GET /api/accounts/:id` (accounts.ts) | `pages.retrieve` | `notion-fetch` | `mapPage` | frontend · T5 | Usata anche da `GET /api/stats/dashboard`. |
| `POST /api/accounts` (accounts.ts) | `pages.create` su Journals | `notion-create-pages` | campi opzionali aggiunti solo se presenti; `Status` è tipo *status* (non select); body **non validato** | frontend · T8 | Account di test per la verifica: D2 in PLAN.md. |
| `PATCH /api/accounts/:id` (accounts.ts) | `pages.update` su Journals | `notion-update-page` | `profitTargetPct`/`maxDailyLossPct`/`maxOverallLossPct`/`minTradingDays`: `!== undefined` (quindi `null` azzera); altri campi solo se truthy; body **non validato** | frontend · T8 | `name` e `description` vuoti vengono ignorati (truthy). |
| `GET /api/instruments` (instruments.ts) | `databases.query` su Instruments: filtro `Active` = true (default, se `activeOnly !== 'false'`), filtro `JournalId` relation contains (opzionale); sort `Name` asc | `notion-query-data-sources` (rows) | `mapPage` (`server/notion/instruments.ts`) | frontend · T5 | Come per trades, il filtro relation passa l'**ID**: serve l'URL completo (SPIKE). |
| `GET /api/instruments/:id` (instruments.ts) | `pages.retrieve` | `notion-fetch` | `mapPage` | frontend · T5 | Usata anche da `POST /api/trades` per il nome del trade. |
| `POST /api/instruments` (instruments.ts) | `pages.create` su Instruments | `notion-create-pages` | `Active` default true; `Symbol` come rich text; campi opzionali solo se presenti; body **non validato** | frontend · T8 | Nessuna verifica di unicità del simbolo. |
| `PATCH /api/instruments/:id` (instruments.ts) | `pages.update` su Instruments | `notion-update-page` | solo `leverage`, `pipValue`, `contractSize`, `tickSize`, `active` (se non null) | frontend · T8 | Il resto del body viene ignorato in silenzio. |
| `GET /api/rules` (rules.ts) | `databases.query` su Rules: filtro `IsActive` = true; sort `RuleNumber` asc | `notion-query-data-sources` (rows) | mapping **inline** nella route (non in `server/notion/`): name da title, `ruleNumber`, `ruleText`, `reason`, `isActive` | frontend · T5 | Data source di Rules **non** verificato in SPIKE: `TODO` (non indovinare l'ID). Il mapping va spostato in T4 (routines con rules). |
| `GET /api/routines/today` (routines.ts) | 3 letture in parallelo: `databases.query` su DailyRoutines filtrato per `Date` = data (page_size 1); `databases.query` su DailyRoutines ultime 60 (sort `Date` desc); `databases.query` su Trades con accountId, from/to = data (solo se `accountId`) | `notion-query-data-sources` ×2 (+ una per i trade) | data default = `new Date().toISOString()` (**UTC**); `computeStreak` e `DAILY_TRADE_LIMIT` da `src/lib/routine.ts` (già puri, nel frontend) | frontend · T5 | Il filtro data per uguaglianza: SPIKE verifica solo `date_is_on_or_after/before`. Usare entrambi con la stessa data: `TODO` finché non verificato. Data di oggi in UTC: sbagliata vicino a mezzanotte in Italia. |
| `PATCH /api/routines/today` (routines.ts) | `databases.query` su DailyRoutines per data (find); poi `pages.update` se esiste, altrimenti `pages.create` | `notion-query-data-sources` + `notion-update-page` oppure `notion-create-pages` | validazione `UpdateRoutineSchema` (zod); `MorningReviewTime` = ora locale del server `HH:mm` quando `morningReviewDone` passa a true; in create, `Name` = data | frontend · T8 | Find + write non sono atomici: due chiamate concorrenti possono creare due pagine per la stessa data. L'ora va calcolata nel browser. |
| `GET /api/routines/recent` (routines.ts) | `databases.query` su DailyRoutines, sort `Date` desc, page_size = `limit` | `notion-query-data-sources` (rows) | `limit` default 7, tetto 30 | frontend · T5 | Rispetta il limite di 100 righe per pagina. |
| `GET /api/stats/dashboard` (stats.ts) | `pages.retrieve` su Journals (`getAccount`) + `databases.query` su Trades per accountId, in parallelo | `notion-fetch` + `notion-query-data-sources` (rows) | tutta la logica è inline nella route: equity curve, win rate, progresso FTMO, `todayPnl`, `recentTrades` (primi 5). Rispondere 400 senza `accountId` | frontend · T2 (calcolo puro) + T5 (dati) | `today` in UTC (`toISOString`): da passare come parametro (T2). `weeklyWinRate` si chiama "weekly" ma è calcolato su **tutti** i trade. `ruleViolationsToday` è `0` con TODO. |

## Non portabile

Elementi che il runtime artifact non può coprire come il backend, o che il backend non fa ancora.

- **Nessun cron e nessun webhook.** Nel repo non c'è alcun job pianificato, `setInterval` o endpoint di webhook
  (verificato con ricerca su `server/` e `src/`). Un eventuale calcolo periodico (es. ricalcolo ATR, riepilogo settimanale)
  richiederebbe un task pianificato esterno: fuori scope.
- **Upload screenshot mai implementato.** La proprietà `Screenshots` esiste nello schema previsto
  (`CLAUDE.md`, `docs/NOTION-SCHEMA.md`), ma nel codice non c'è alcuna chiamata di upload né lettura di file.
  Il connettore non ha un tool di upload verificato: resta fuori dal runtime artifact finché non si verifica un percorso.
- **Paginazione oltre 100 righe.** Nel backend `listTrades`, `listAccounts`, `listInstruments` e `listRecentRoutines`
  leggono una sola pagina (Notion ne restituisce al massimo 100) e non seguono `has_more`/`next_cursor`.
  Il problema esiste già in locale: oltre 100 trade le liste sono troncate. Nel runtime artifact la paginazione
  (`next_cursor`, SPIKE) va gestita in T5; per le statistiche va completa, altrimenti i totali sono sbagliati.
- **Endpoint `GET /api/health`** (`server/app.ts`): nessuna chiamata Notion; nel runtime artifact non serve.
- **Credenziali:** il token `NOTION_TOKEN` resta lato server nel runtime locale. Nel runtime artifact l'accesso è
  quello dell'utente tramite il connettore: nessun segreto nel bundle.

## Differenze di formato

Le letture via connettore non restituiscono lo stesso formato della REST API. Dettagli e chiamate reali in
[SPIKE.md](SPIKE.md); qui solo il riepilogo delle conseguenze per le route sopra.

- **`notion-query-data-sources` (rows):** oggetto piatto per riga; date espanse in `date:<Campo>:start` e `:is_datetime`;
  relazioni e multi-select come stringa JSON di array; campi vuoti omessi; `url` sempre presente (l'ID è nell'URL).
  Il parser di riga va fatto per entità (T4).
- **Testi con escape markdown:** valori come `PartialCloses` arrivano con caratteri escapati (`\[\{…`):
  vanno de-escapati prima di `JSON.parse`.
- **`notion-fetch` su una pagina:** proprietà come JSON dentro `<properties>…</properties>` in un campo `text`;
  relazioni come array veri; a capo come `<br />`. Serve un parser separato per `GET …/:id` (T4).
- **Filtri relation:** accettano solo l'URL completo della pagina (`https://app.notion.com/p/<id32>`);
  ID nudo o UUID con trattini danno `invalid_filter`. Vale per trades, instruments e il filtro di `GET /api/trades`.
- **Scritture (`notion-create-pages`, `notion-update-page`):** formato dei valori "SQLite" (date in `date:X:start`
  + `date:X:is_datetime`, relazioni come array di URL/ID, multi-select da verificare). Il formato va provato in T8
  con l'account di test (D2).
- **`RiskPercent`:** scale diverse nei dati (es. 0,0166 e 0,48): da chiarire (D1) prima di T8.
- **Data sources:** Trades, Journals e Instruments sono verificati in SPIKE; **Rules** e **DailyRoutines** no
  (`TODO`, da verificare con `notion-fetch` sul database prima di T4/T5).
