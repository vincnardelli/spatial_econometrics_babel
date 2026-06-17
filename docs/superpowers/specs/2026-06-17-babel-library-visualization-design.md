# Babel — Biblioteca visuale della letteratura spatial

**Data:** 2026-06-17
**Stato:** Approvato (design)

## Obiettivo

Visualizzare la collezione di pubblicazioni "spatial" come una **biblioteca**: una parete di
librerie i cui dorsi sono i singoli paper. Tutti visibili allo zoom-out; leggibili
individualmente, in ordine cronologico, allo zoom-in. Applicazione **JavaScript** statica,
**deployabile su GitHub Pages o Google Cloud Run**.

## Sorgente dati

`data/data.parquet` — export bibliometrico tipo Scopus, 169.478 record, 41 colonne,
279 MB. Campi rilevanti: `Title`, `Year`, `Source title` (rivista), `DOI`, `Authors`,
`Cited by`, `spatial_classification`, `subcategory_classification`.

**Scope della collezione:** solo il **nucleo spatial**, cioè i record con
`spatial_classification ∈ {spatial statistics, spatial econometrics}`.
→ **57.791 libri**, 7.061 riviste, 96% con DOI, anni **1973–2026**.

## Decisioni di design (esito brainstorming)

| Tema | Decisione |
|------|-----------|
| Collezione | Solo nucleo spatial (~58k), non tutti i 169k |
| Scaffale | Libreria = **5 ripiani × 20 = 100 libri** |
| Disposizione | Librerie affiancate (A1): si riempiono dall'alto in basso in ordine cronologico, poi a fianco; a capo in basso |
| Ordinamento | Cronologico per `(Year, id)` |
| Colore dorso | **Tonalità HSL da hash(journalId)** — un colore stabile per rivista |
| Rendering | **WebGL via PixiJS** |
| Dettagli | Titolo, autori, rivista, anno, citazioni, categoria/sottocategoria, link DOI. **Niente abstract.** |
| Filtri | Rivista (autocomplete), categoria, sottocategoria |
| Comportamento filtri | Libri esclusi **nascosti**; il muro **si re-impacchetta** sul sottoinsieme |
| Timeline | Asse 1973→2026 con play/pausa e scrub; compone con i filtri |
| Build/deploy | **Vite → `dist` statico**; GitHub Pages (primario) o Cloud Run (nginx, stesso bundle) |

## Architettura

### A. Pipeline dati (offline, una tantum)

Script di build `scripts/build_data.py` (Python + DuckDB, già disponibili in locale):

1. Legge `data/data.parquet`, filtra il nucleo spatial.
2. Ordina per `(Year, id)`.
3. Emette in `public/data/`:
   - **`books.json`** — formato **colonnare compatto**, array paralleli di pari lunghezza:
     - `year`: interi (Int16)
     - `journal`: id rivista (Int16; 7.061 < 32.767)
     - `cat`: Int8 (0 = statistics, 1 = econometrics)
     - `sub`: Int8 (0 = n/d, 1 = application, 2 = computational, 3 = theoretical)
     - `title`: stringhe
     - `authors`: stringhe
     - `doi`: stringhe (vuota se assente)
   - **`journals.json`** — mappa `id → nome rivista`. Il colore **non** è memorizzato:
     si calcola a runtime come `hsl(hash(id) % 360, 70%, 55%)`.
   - **`meta.json`** — `{ minYear, maxYear, count, perBookcase: 100, perShelf: 20 }`.
4. Niente abstract nel bundle. Il parquet originale resta solo sorgente locale.

Dimensione attesa: **3–5 MB gzip** per `books.json`.

### B. Frontend statico

Progetto **Vite** (vanilla JS + PixiJS). Moduli con responsabilità singola:

- **`data/loader.js`** — fetch e parse di `books.json` / `journals.json` / `meta.json`
  in strutture tipizzate in memoria. *Dipende da:* file statici.
- **`model/collection.js`** — stato della collezione: indici, predicato di filtro corrente,
  insieme attivo (id dei libri visibili dati filtri + soglia timeline). Espone
  `visibleIds()` e notifica i cambiamenti. *Dipende da:* loader.
- **`layout/wall.js`** — funzione **pura** che, dato l'elenco ordinato dei libri visibili e
  le dimensioni viewport, calcola posizione/dimensione di ogni dorso (libreria 5×20,
  affiancamento, a capo) e, dato un punto, restituisce l'id del libro (hit-test analitico).
  *Dipende da:* solo numeri (testabile in isolamento).
- **`render/pixiWall.js`** — disegna i dorsi con PixiJS in un container trasformabile;
  gestisce zoom/pan e applica il layout. *Dipende da:* wall.js, collection.js, PixiJS.
- **`ui/filters.js`** — controlli rivista (autocomplete) / categoria / sottocategoria;
  aggiorna il predicato in collection.js. *Dipende da:* collection.js.
- **`ui/details.js`** — pannello dettagli su click (titolo, autori, rivista, anno,
  citazioni, categoria/sottocategoria, link `https://doi.org/<DOI>`). *Dipende da:* collection.js.
- **`ui/timeline.js`** — asse temporale con play/pausa e scrub; imposta la soglia anno in
  collection.js; al play anima la soglia da `minYear` a `maxYear`. *Dipende da:* collection.js, meta.

### C. Flusso dati a runtime

```
file statici → loader → collection (stato)
                              │
        filtri + soglia timeline → visibleIds (ordinati per anno,id)
                              │
                    wall.layout(visibleIds, viewport)
                              │
                       pixiWall (render)
        click → wall.hitTest(point) → details panel
```

- **Filtri:** ricalcolano `visibleIds`; wall **re-impacchetta** sul sottoinsieme.
- **Timeline:** la soglia anno entra nello stesso predicato (mostra libri con `year ≤ soglia`),
  quindi filtri e timeline si compongono naturalmente. Default al load: soglia = `maxYear`
  (tutti visibili).
- **Colore:** `hsl(hash(journalId) % 360, 70%, 55%)`, costante per rivista.

### D. Deploy

- **GitHub Pages (primario):** `vite build` → `dist/` (include `public/data/`). Workflow
  GitHub Actions che builda e pubblica su Pages. `base` di Vite impostata sul nome repo.
- **Cloud Run (alternativa):** `Dockerfile` con nginx che serve `dist/`. Nessun backend.
  Stesso artefatto statico.

## Performance

- `books.json` 3–5 MB gzip: caricamento ~1–2 s.
- 57k dorsi in PixiJS in un unico container (ParticleContainer/Graphics), con culling fuori
  viewport. Hit-test **analitico** dalla griglia (nessun listener per-dorso).
- Re-pack su filtro: ricalcolo layout O(n) su numeri, poi re-upload posizioni a Pixi.

## Testing

- **`layout/wall.js`** — unit test puri: numero librerie, posizione del libro k-esimo,
  hit-test inverso (punto → id) coerente con posizione → id.
- **`model/collection.js`** — `visibleIds` per combinazioni di filtri + soglia timeline
  (incluso re-pack: gli id risultano contigui e ordinati).
- **Build dati** — test che lo script produca array paralleli di pari lunghezza, anni nel
  range, id rivista validi.

## Non in scope (YAGNI)

- Abstract e ricerca full-text.
- Backend / API / database a runtime.
- I 111k record fuori dal nucleo spatial.
- Account, salvataggio stato lato server, condivisione URL stateful (eventuale estensione futura).
