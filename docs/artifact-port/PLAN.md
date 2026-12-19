# Piano di lavoro: trade-journal come artifact Claude (runtime connettore Notion)

**Branch di integrazione:** `feat/claude-artifact-runtime` (da `main` @ `46ab91e`)
**Ultimo aggiornamento:** 2026-12-19, revisione finale chiusa e correzioni mergiate (T9); PR verso `main` aperta, merge da approvare.
**Fonti:** `HANDOFF.md` (richiesta originale), `SPIKE.md` (formati verificati sul connettore reale).

---

## Stato

Aggiorna questa tabella **solo la sessione coordinatrice**, sul branch di integrazione, dopo il merge di ogni task.
Legenda: ⏳ da fare · 🔄 in corso · 👀 PR aperta · ✅ mergiato · ⛔ bloccato

| ID | Task | Branch | Ondata | Modello | Swarm | Stato | PR / note |
|---|---|---|---|---|---|---|---|
| T1 | Inventario route → `MAPPING.md` | `feat/car-t1-mapping` | 1 | Haiku | no  | ✅ | #3 · 18 route, non 20 (`/api/health` in `server/app.ts`) |
| T2 | Calcoli dashboard in modulo puro + test | `feat/car-t2-stats-module` | 1 | Sonnet | no  | ✅ | #2 · `today` ora data locale (`localDateString`) |
| T3 | `JournalRepository` + `HttpBackendRepository`, hook ricablati | `feat/car-t3-repository` | 1 | Sonnet | no  | ✅ | #1 · parziale: `LogTrade.tsx`, `TradeLog.tsx` importano ancora `api.ts` (file fuori lista) |
| T4 | Parser formato connettore, uno per entità | `feat/car-t4-mcp-parsers` | 1 | Sonnet | **sì, 4 worker**  | ✅ | #4 · TODO scrittura: multi-select, checkbox, escape testo; id = 32 hex |
| T3b | Completa T3 nelle pagine + fix errori `tsc`/lint preesistenti | `feat/car-t3b-fixes` | 1 | Sonnet | no | ✅ | #5 · gate tutto verde; `build` OK |
| T5 | `ClaudeMcpRepository` in sola lettura + selezione runtime | `feat/car-t5-mcp-read` | 2 | Sonnet | no | ✅ | #7 · TODO(T7): firma `callTool`, codici errore auth, chiave righe del payload |
| T6 | Build artifact: `HashRouter`, `base: './'`, `dist-artifact/`, `capabilities.json` | `feat/car-t6-artifact-build` | 2 | Haiku | no | ✅ | #6 · modalità artifact letta da `argv` in `vite.config.ts` |
| T7 | Artifact in sola lettura su claude.ai + verifica manuale | — (coordinatore) | 3 | Sonnet | no | ✅ | letture verificate dall'utente; avvisi di errore #8, #9; artifact v`1797677031-18b1` da `352fbc1` |
| T8 | Scritture in `ClaudeMcpRepository` (create/update/close, routine, account, strumenti) | `feat/car-t8-mcp-writes` | 4 | Sonnet | no | ✅ | #10; artifact v`1797680537-b103` da `c9d41cc`; salvataggi da claude.ai ancora da provare; account e strumenti esclusi: nessuna UI né metodo del repository li scrive |
| T9 | Review finale, lista non-portabile, PR verso `main` | `feat/claude-artifact-runtime` | 5 | **Opus** | sì, review | 👀 | #11, #12 mergiate; artifact v`1797700365-2fe8` da `06432a6`; PR verso `main` aperta, merge solo con ok dell'utente |

### Decisioni aperte (le prendi tu)

| ID | Domanda | Blocca | Stato |
|---|---|---|---|
| D1 | `RiskPercent`: i dati sono coerenti, sempre in punti percentuali (1 = 1%), verificato con `RiskAmount` / saldo del conto. Il formato della colonna in Notion è invece `percent` (1 = 100%). Deciso dall'utente: si tiene la scala, nessuna correzione ai dati; colonna portata in formato Numero | T8 | ✅ 2026-12-19 |
| D2 | Account su cui provare le scritture | T8 | ✅ deciso dall'utente (2026-12-19): account `FTMO` esistente |
| D3 | Dopo il merge: il backend resta (due build) o si spegne? Proposta: resta almeno 4 settimane | T9 | ⏳ proposta: resta |

---

## Ruoli e sessioni

- **Sessione coordinatrice** (una, in questo repo, sul branch di integrazione, modello **Sonnet**):
  avvia le sotto-sessioni, legge i loro report, controlla le diff, fa merge delle PR dei task nel branch di integrazione,
  aggiorna la tabella Stato. Non scrive codice di prodotto. Passa a Opus solo per T9.
- **Una sotto-sessione per task**, ciascuna nel proprio worktree e sul proprio branch (tabella sopra), creato dal branch di integrazione
  aggiornato. A fine lavoro: test verdi, commit, push, PR **verso `feat/claude-artifact-runtime`** (mai verso `main`), report di 5 righe.
- Le sotto-sessioni **non** modificano `PLAN.md`: lo stato lo aggiorna solo il coordinatore, così non ci sono conflitti.

### Criterio di scelta del modello

| Tipo di lavoro | Modello |
|---|---|
| Lavoro meccanico con un template chiuso (tabelle, config di build, rinomina) | Haiku |
| Scrivere codice e test con giudizio locale | Sonnet |
| Review trasversale, decisioni di architettura, escalation di un task bloccato | Opus |
| Calcoli e controlli numerici | codice e test, non un modello |

Swarm solo dove il lavoro si divide in pezzi **indipendenti con file separati** (T4, review di T9). Il resto è sequenziale dentro la sessione.

### Ondate

```
Ondata 1 (in parallelo):  T1 · T2 · T3 · T4
Ondata 2 (in parallelo):  T5 · T6            ← dopo il merge di T2, T3, T4
Ondata 3:                 T7                 ← dopo il merge di T5, T6
Ondata 4:                 T8                 ← dopo T7 e D1, D2
Ondata 5:                 T9
```

I file toccati dai task della stessa ondata non si sovrappongono (vedi "File" in ogni task). Se un task deve toccare un file non suo, si ferma e lo segnala al coordinatore.

---

## Quality gate (ogni task, prima della PR)

```bash
export PATH="/Users/esantori/.local/share/mise/shims:$PATH"
npx vitest run          # baseline: 160 test verdi dopo l'ondata 2 (85 all'inizio); nessuno può diventare rosso
npx tsc -b              # nessun errore di tipi
npm run lint            # nessun errore nuovo
```

Da T6 in poi anche: `npm run build` (build attuale) e `VITE_RUNTIME=artifact npm run build:artifact`.
Il backend locale deve continuare a funzionare: `npm run dev` deve mostrare dashboard e trade log come prima.

## Regole valide per tutti i task

- Notion resta l'unico database. Nessun segreto lato client. Il backend Hono non si cancella.
- Fixture dei test **inventate**: mai copiare righe reali da Notion nel codice o nei test.
- Valori da Notion mai trattati come markup (React lo fa già; attenzione a `dangerouslySetInnerHTML`, label di grafici, attributi). Link solo se iniziano con `https://`.
- Argomenti dei tool del connettore: solo quelli verificati in `SPIKE.md` o con `describeTool`. Se mancano, `TODO` esplicito, non indovinare.
- Commit in inglese, stile del repo (`feat:`, `chore:`, `test:`), con la riga Co-Authored-By.

---

## Task

### T1 — Inventario route → `MAPPING.md` (Haiku)
**File:** solo `docs/artifact-port/MAPPING.md`.
Una riga per ognuna delle 20 route in `server/routes/*.ts`, colonne fisse:
`route | metodo Notion oggi | tool del connettore | logica extra | destinazione (frontend / task pianificato / da eliminare) | note`.
Tool del connettore: `databases.query` → `notion-query-data-sources` (rows), `pages.retrieve` → `notion-fetch`,
`pages.create` → `notion-create-pages`, `pages.update` → `notion-update-page`.
Più una sezione "Non portabile" (oggi: nessun cron o webhook; upload screenshot mai implementato; paginazione oltre 100 righe da gestire) e una sezione "Differenze di formato" che rimanda a `SPIKE.md`.
**Fatto quando:** 20 righe, ogni riga verificata leggendo il file della route.

### T2 — Calcoli dashboard in modulo puro (Sonnet)
**File:** `src/lib/stats.ts`, `src/lib/stats.test.ts`, `server/routes/stats.ts`.
Sposta da `server/routes/stats.ts` in `src/lib/stats.ts` equity curve, win rate e progressi FTMO come funzioni pure
(`computeDashboard(account, trades, today)`), con `today` passato come parametro (data locale, non `toISOString`).
La route Hono le importa (come già fa con `src/lib/routine.ts`). Output identico a oggi.
**Fatto quando:** test che coprono account Funded e non Funded, giorno senza trade, trade senza `closeDate`; la risposta di `/api/stats/dashboard` non cambia.

### T3 — `JournalRepository` (Sonnet)
**File:** `src/lib/repository/types.ts`, `src/lib/repository/http.ts`, `src/lib/repository/index.ts`, `src/hooks/*`, `src/lib/api.ts`.
Interfaccia con un metodo per ogni funzione di `src/lib/api.ts` (stessi tipi di `schema.ts`), più `getDashboard(accountId)`.
`HttpBackendRepository` incapsula le fetch di oggi. `index.ts` esporta l'implementazione scelta (per ora solo HTTP; il ramo `artifact` lo aggiunge T5).
Gli hook TanStack Query usano il repository, non `api.ts`.
**Fatto quando:** nessun componente o hook importa più `api.ts` direttamente; app locale invariata.

### T4 — Parser del formato connettore (Sonnet, swarm di 4)
**File:** `src/lib/notion-mcp/shared.ts` più un file e un test per entità: `trades.ts`, `accounts.ts`, `instruments.ts`, `routines.ts` (con `rules`).
La sessione scrive prima `shared.ts` (utility verificate in `SPIKE.md`: array da stringa JSON, de-escape markdown, id dall'URL,
estrazione del blocco `<properties>` di `notion-fetch`, date espanse), poi lancia **4 sotto-agenti Sonnet in parallelo**, uno per entità.
Ogni worker legge lo schema del suo data source (`notion-fetch` sul database, solo schema), il mapper attuale in `server/notion/<entità>.ts`
e scrive: `parse<Entità>Row` (formato rows), `parse<Entità>Page` (formato fetch), `to<Entità>Properties` (formato di scrittura, da schema dei tool), con test su fixture inventate.
**Fatto quando:** ogni parser restituisce lo stesso tipo di dominio dell'attuale `mapPage`; test verdi.

### T5 — `ClaudeMcpRepository` in sola lettura (Sonnet)
**File:** `src/lib/repository/mcp.ts`, `src/lib/repository/mcp-client.ts`, `src/lib/repository/index.ts`, `src/config/notion-sources.ts`.
`mcp-client.ts`: attesa di `claude.use("mcp")` (può essere `null`), wrapper di `callTool` che mappa gli errori per codice (vedi `HANDOFF.md`), retry solo se `retryable` e solo in lettura.
Lettura via `callTool` dentro le `queryFn` di TanStack Query (niente doppia cache); `invalidate` dopo ogni scrittura (in T8).
Filtro relazione con **URL completo** della pagina. Paginazione con `next_cursor`. `getDashboard` = query + `computeDashboard` di T2.
I metodi di scrittura lanciano `NotImplemented` con messaggio chiaro (li fa T8). Stato del connettore esposto alla UI (banner "connettore non disponibile" e freschezza dati).
**Fatto quando:** test con un client finto; `index.ts` sceglie in base a `import.meta.env.VITE_RUNTIME`.

### T6 — Build artifact (Haiku)
**File:** `vite.config.ts`, `src/main.tsx`, `package.json` (solo script), `docs/artifact-port/capabilities.json`, `.gitignore`.
Script `build:artifact` con `--mode artifact` e `outDir: dist-artifact`, `base: './'`. `HashRouter` solo quando `VITE_RUNTIME=artifact` (in locale resta `BrowserRouter`).
Nessuna chiamata a host esterni oltre ai CDN ammessi. `capabilities.json`:
`{"mcp":{"servers":[{"server":"Notion","tools":["notion-query-data-sources","notion-fetch"]}]}}` (T8 aggiunge i tool di scrittura).
**Fatto quando:** le due build passano; `dist-artifact/index.html` usa solo path relativi.

### T7 — Verifica in sola lettura (coordinatore)
Aggiorna l'artifact di prova (`https://claude.ai/artifact/NAayS4u71CBxZhE8CfEa6V`) con `dist-artifact/`, dichiara le capability, tu apri la pagina e dai il consenso.
Checklist: dashboard, trade log, filtri per account e date, banner con connettore staccato, freschezza dati.
**Fatto quando:** checklist passata; problemi trovati diventano task o fix sul branch di T5/T6.

### T8 — Scritture (Sonnet)
**File:** `src/lib/repository/mcp.ts`, parser `to*Properties` se serve correggerli, `docs/artifact-port/capabilities.json`.
`createTrade`, `updateTrade`, `closeTrade`, `upsertRoutine`, create/update di account e strumenti via `notion-create-pages` / `notion-update-page`
(`allow_async: false`). Prima di ogni scrittura nessun retry automatico; dopo, `invalidate` e rilettura.
Verifica **solo sull'account di test (D2)**: multi-select, round-trip di `PartialCloses` con caratteri speciali, `RiskPercent` secondo D1.
**Fatto quando:** ogni scrittura provata una volta sull'account di test e riletta uguale.

### T9 — Chiusura (Opus, review in swarm)
Review del branch di integrazione con 3 revisori in parallelo (correttezza dei parser e delle scritture, sicurezza ed escape, regressioni della versione locale).
Aggiorna `MAPPING.md` (sezione "Non portabile"), `docs/STATUS.md`, `CLAUDE.md` (nuovo runtime). PR `feat/claude-artifact-runtime` → `main`: il merge lo approvi tu.

---

## Registro

| Data | Evento |
|---|---|
| 2026-12-17 | Spike completato (`SPIKE.md`); piano scritto e salvato; branch di integrazione creato. |
| 2026-12-17 | Ondata 1 mergiata: T1 (#3), T2 (#2), T3 (#1), T4 (#4). Gate sul branch: vitest 147/147; `tsc -b` 10 errori e lint 1 errore, **già presenti** prima dell'ondata (`schema.test.ts`, `Routine.tsx:290`, `vite.config.ts:7`, `TradeLog.tsx:28`); `npm run build` fallisce per gli stessi errori di `tsc`. Lint analizza anche `.claude/worktrees/`. |
| 2026-12-17 | Da decidere prima dell'ondata 2: fix degli errori preesistenti (servono a T6, che richiede `npm run build` verde) e completamento di T3 nelle due pagine. Da T4 per T5: `DashboardStats` è definito sia in `stats.ts` sia in `repository/types.ts`; schema Rules/DailyRoutines non verificato dal vivo; `ATRUpdatedAt` è number in Notion. |
| 2026-12-17 | T3b mergiato (#5): nessun file fuori da `repository/` importa più `api.ts`; `DashboardStats` unico (in `stats.ts`); `tsc -b` 0 errori, lint 0 errori, `npm run build` OK. Avviata l'ondata 2 (T5, T6). |
| 2026-12-17 | Ondata 2 mergiata: T6 (#6), T5 (#7). Gate sul branch: vitest 160/160, `tsc -b` 0, lint 0 errori, `npm run build` e `npm run build:artifact` OK; `dist-artifact/index.html` solo path relativi, nessun host esterno nel bundle. T5 e T6 eseguiti dalle sessioni di T4 e T1 (stesso modello). |
| 2026-12-17 | Da verificare in T7 (dal vivo): firma di `callTool` (assunta `callTool(server, tool, input)`), forma degli argomenti di `notion-query-data-sources` (`{data:{mode,data_source_url,filter,sort,limit,start_cursor}}`), chiave delle righe (`results`), codici errore di autorizzazione, `notion-fetch` con URL di pagina e id a 32 hex. Freschezza = ultimo successo locale (`callTool` non dà `cache.storedAt`). Data source DailyRoutines verificato da T5 (checkbox in lettura `__YES__`/`__NO__`); Rules registrato ma non usato. Per T9: togliere il cast di `import.meta` in `main.tsx` (ora c'è `vite-env.d.ts`). |
| 2026-12-17 | T7: build `dist-artifact/` (da `8e2a750`) letta per intero (4 agenti Haiku: nessun host esterno, nessun segreto, nessun HTML da dati) e caricata sull'artifact di prova (versione `1797521769-bbe4`); capability Notion già dichiarata e invariata. Aggiunto a mano nella build il meta `claude:search` richiesto dal server: va messo nel sorgente `index.html`. Trovati: numero conto `FTMO #…` scritto nel codice della sidebar (`App.tsx`), da togliere prima di condividere; export CSV via download, bloccato nel frame dell'artifact. |
| 2026-12-19 | T7: l'utente conferma che le letture funzionano dal vivo. Difetto: i salvataggi falliti non mostrano errori (in `Routine.tsx` l'errore non è mai mostrato) → T7b. |
| 2026-12-19 | Correzione a `SPIKE.md`: anche la modalità `rows` di `notion-query-data-sources` ha una quota, condivisa da tutto il workspace e da tutte le app collegate (`usage_limit_reached`, riparte dopo circa 25 minuti). La modalità `view` funziona anche a quota esaurita. Dashboard e routine rileggono ogni 60 secondi: nell'artifact il polling va tolto. |
| 2026-12-19 | T7b (#8) e T7c (#9) mergiati: ogni salvataggio fallito mostra un avviso, e chiudere l'avviso non chiude la finestra del trade. Gate: vitest 162/162, `tsc -b` 0, lint 0 errori, due build OK. Provati in Chromium sulla build artifact con connettore finto e dati inventati, non ancora su claude.ai. Artifact aggiornato alla versione `1797677031-18b1`; bundle confrontato con quello già letto per intero: cambiano solo le parti delle due PR. Meta `claude:search` ora nel sorgente `index.html`. |
| 2026-12-19 | D1 decisa: 1 = 1%. In Notion il formato della colonna `RiskPercent` (Trades) è passato da `percent` a `number`; nessun valore modificato. T8 avviato. |
| 2026-12-19 | T8 (#10) mergiato. Gate: vitest 176/176, `tsc -b` 0, lint 0 errori, due build OK. Trade di prova `TEST T8 260101-0900` su FTMO creato, modificato e chiuso (parziale e finale), poi riletto con `notion-fetch`: valori corretti. In Chromium con Notion finto: create, close e routine scrivono una volta sola; errore e quota esaurita mostrano l'avviso. Artifact `1797680537-b103`, con i tool di scrittura dichiarati. Da provare dal vivo: salvataggi da claude.ai, routine su Notion, testo scritto riletto in modalità `rows` (quota esaurita). |
| 2026-12-19 | Correzione a `SPIKE.md`: anche `notion-fetch` restituisce i testi con escape markdown, `PartialCloses` compreso. `allow_async: false` e il round-trip dei testi sono verificati. Rischio noto: la routine fa cerca-poi-crea, quindi due salvataggi contemporanei possono creare due pagine per lo stesso giorno. |
| 2026-12-19 | T9, revisione con 3 revisori Opus (parser e scritture, sicurezza, versione locale) su `da76dfa`. Difetti principali confermati: timer locale di 45 s più corto dell'attesa di claude.ai (rischio di trade doppi); chiusura costruita da dati in cache (rischio di perdere una chiusura parziale); codici di errore del runtime ipotizzati e sbagliati; dati ancora visibili dopo la perdita dell'accesso; "oggi" locale confrontato con date UTC (trade tra 00:00 e 02:00 non contati, anche in locale). Il repository GitHub è pubblico: segnalato all'utente. |
| 2026-12-19 | T9a (#11, pulizie e documentazione) e T9b (#12, correzioni) mergiati. La prova in Chromium su #12 ha trovato altri tre difetti, corretti prima del merge: secondo clic rapido perso nella routine, nome del conto visibile dopo la perdita dell'accesso, ciclo infinito di letture nello stesso caso. Gate: vitest 249/249, `tsc -b` 0, lint 0 errori, due build OK; 16 scenari in Chromium con Notion finto passati. Artifact `1797700365-2fe8`. |
| 2026-12-19 | Ancora da provare dal vivo: salvataggi da claude.ai, routine su Notion, testo scritto riletto in modalità `rows`, copia del CSV negli appunti nel frame dell'artifact. Nel runtime locale il giorno della routine segue il fuso del server. |
