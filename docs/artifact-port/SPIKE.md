# Spike: trade-journal via Notion connector (2026-12-17)

Artifact di prova: https://claude.ai/artifact/NAayS4u71CBxZhE8CfEa6V (privato)
Capability dichiarata: `{"mcp":{"servers":[{"server":"Notion","tools":["notion-query-data-sources","notion-fetch"]}]}}`

## Verificato dal connettore (chiamate reali)
- `notion-query-data-sources` in `mode: "rows"` funziona sul piano attuale: filtri + sort, max 100 righe/pagina,
  `next_cursor`/`has_more` per paginare, nessuna quota SQL. Sostituisce `notion.databases.query`.
- Il filtro su relazione (`relation_contains`) accetta SOLO l'URL completo della pagina
  (`https://app.notion.com/p/<id32>`); ID nudo o UUID con trattini → `invalid_filter`.
- Filtri su date (`date_is_on_or_after/before`, `YYYY-MM-DD`) combinati in AND con la relazione: OK.
- Data source: Trades `collection://3115e61f-183d-80a3-bd2a-000beadbc475`,
  Journals `collection://3115e61f-183d-80fd-b131-000bda8a75ff`, Instruments `collection://3115e61f-183d-8083-8b25-000bd92998aa`.

## Formato dei dati (diverso dalla REST API)
- Rows mode: oggetto piatto per riga. Date espanse (`date:OpenDate:start`, `:is_datetime`),
  relazioni e multi-select come STRINGA JSON di array, campi vuoti omessi, `url` sempre presente (id = 32 hex nell'URL).
- Testi con escape markdown (`\[\{…`): `PartialCloses` va de-escapato prima di `JSON.parse`.
- `notion-fetch` su una pagina: proprietà come JSON dentro `<properties>…</properties>` in un campo `text`;
  qui le relazioni sono array veri e gli a capo sono `<br />`. Serve un parser a parte per `getTrade`.

## Scritture (da schema dei tool, NON eseguite nello spike)
- `notion-create-pages`: `parent: {data_source_id}`, properties con valori "SQLite":
  date in `date:X:start` + `date:X:is_datetime`, relazioni come array di URL/ID, numeri come number,
  status/select come stringa, multi-select presumibilmente stringa JSON di array → TODO verificare.
- `notion-update-page`: `command: "update_properties"`, stesso formato.
- Da verificare al primo uso reale: escape del testo in scrittura (round-trip di `PartialCloses`), `allow_async: false`.

## Da segnalare
- `RiskPercent` ha scale incoerenti nei dati (0.0166 vs 0.48): da chiarire prima di calcoli lato client.
