# Handoff originale: trade-journal → artifact Claude con connettore Notion

> Documento di partenza (2026-12-17). Le correzioni emerse dallo spike sono in `SPIKE.md`;
> il piano operativo vincolante è `PLAN.md`. Dove differiscono, vale `PLAN.md`.

## Obiettivo
Portare `trade-journal` a girare come artifact su claude.ai, eliminando il backend.
Oggi il backend legge/scrive su Notion con un token in env. Nell'artifact la pagina
chiamerà Notion tramite il connettore Notion di claude.ai (credenziali dell'utente,
nessun token nel codice). Notion resta l'unico database: niente migrazione dati.

## Regole
- Prima di tutto leggi i piani/README esistenti del repo e rispettali.
- Lavora su un branch nuovo: `feat/claude-artifact-runtime`. Non toccare main.
- Non rompere la versione attuale: il backend deve continuare a funzionare in locale.

## Step
1. **Inventario**: elenca tutte le route del backend e per ognuna cosa fa su Notion
   (query DB, create page, update page, archive, ecc.) + eventuale logica (validazioni,
   calcoli R/size/rischio, regole). Scrivi `docs/artifact-port/MAPPING.md` con tabella:
   route | operazione Notion | logica extra | destinazione (frontend / task pianificato / da eliminare).
2. **Adapter**: introduci un'interfaccia unica tipo `JournalRepository`
   (listTrades, getTrade, createTrade, updateTrade, …) con due implementazioni:
   - `HttpBackendRepository` → chiama il backend attuale (comportamento di oggi)
   - `ClaudeMcpRepository` → usa il runtime artifact (vedi sotto)
   Selezione via build flag (es. `VITE_RUNTIME=artifact`). Nessun segreto lato client.
3. **Logica**: sposta nel frontend (modulo puro, testato) validazioni e calcoli
   oggi nel backend. Cron/webhook/job pesanti → segnali in MAPPING.md come
   "task pianificato", non implementarli.
4. **Build**: target statico multi-file (Vite `base: './'`, path relativi, nessuna
   chiamata a host esterni diversi da CDN). Output in `dist-artifact/`.

## Runtime artifact: come si usa il connettore (vincoli reali)
- `const mcp = await claude.use("mcp")` → può essere `null` (non disponibile /
  non autorizzato). La UI deve renderizzare comunque e mostrare uno stato
  "connettore non disponibile". `use()` risolve DOPO il primo run dello script:
  non leggere mai `window.claude.mcp` o simili, solo `claude.use(...)`.
- Lettura dati da mostrare: `mcp.watchTool(server, tool, input, handler, opts?)`
  (cache + refresh; polling solo con `refetchInterval`). L'handler riceve eventi
  `{type:"data", result}` → leggi `event.result.payload`; gestisci gli eventi di errore.
- Azioni (create/update): `mcp.callTool(...)` una volta, leggi `result.payload`.
  Se il tool risponde con più blocchi di testo, fai il parse di ogni blocco JSON
  di `result.content`.
- Errori: le chiamate fallite fanno REJECT (`tool_error`). Ritenta solo se
  `retryable`; su errori di autorizzazione svuota i dati mostrati.
- Mostra la freschezza dei dati (`cache.storedAt`).
- Argomenti dei tool: NON indovinarli. Usa `describeTool` o osserva una chiamata
  reale; se non sei sicuro lascia un TODO esplicito. Tool Notion attesi
  (da verificare): `notion-query-data-sources`, `notion-fetch`,
  `notion-create-pages`, `notion-update-page`, `notion-search`.
- Sicurezza: i valori che arrivano da Notion non sono mai markup → `textContent`
  o escape di & < > " ' (anche in label di grafici e attributi). Link solo se https://.
- Mai inserire dati reali dell'utente come sample/fixture nel codice.

## Dichiarazione capability (la faccio io alla pubblicazione)
Prepara in `docs/artifact-port/capabilities.json` la dichiarazione minima:
{ "mcp": { "servers": [ { "server": "Notion", "tools": [ ...solo i tool usati... ] } ] } }
Opzionale: "desktop": {} per installarla come app.

## Deliverable
- Branch con adapter + `ClaudeMcpRepository` + logica spostata nel frontend
- `dist-artifact/` buildato
- `docs/artifact-port/MAPPING.md` e `capabilities.json`
- Breve lista di cosa NON è portabile e perché
