# Babel Library Visualization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a static JavaScript web app that renders ~57,791 spatial-econometrics/statistics papers as the spines of a wall of bookshelves, with WebGL rendering, filtering, click-for-details, and a play/scrub growth timeline — deployable to GitHub Pages or Cloud Run.

**Architecture:** An offline Python/DuckDB script pre-bakes the 279 MB parquet into a compact static JSON bundle (committed to the repo). A Vite + PixiJS frontend loads that bundle once, computes the bookshelf layout with pure functions, renders all spines in one WebGL container, and runs filters + timeline entirely client-side over in-memory data.

**Tech Stack:** Python 3 + DuckDB (data build, local only), Vite (bundler/dev), PixiJS v8 (WebGL), Vitest (unit tests), plain ES modules, nginx (Cloud Run option).

---

## File Structure

```
data/data.parquet                 # source (LOCAL ONLY, gitignored)
scripts/build_data.py             # parquet -> public/data/*.json (run locally)
public/data/books.json            # columnar arrays (COMMITTED, ~3-5MB)
public/data/journals.json         # { names: [...] } indexed by journal id
public/data/meta.json             # { minYear, maxYear, count, booksPerShelf, shelvesPerBookcase }
index.html                        # app shell
src/main.js                       # wiring / bootstrap
src/data/loader.js                # fetch + parse bundle
src/render/color.js               # journal id -> color (hash hue)
src/layout/wall.js                # PURE layout math + analytic hit-test
src/model/collection.js           # filter state, filtered order, visible-count
src/render/pixiWall.js            # PixiJS rendering, zoom/pan, click hit-test
src/ui/details.js                 # details panel on click
src/ui/filters.js                 # journal autocomplete + category + subcategory
src/ui/timeline.js                # play/pause/scrub timeline
src/styles.css                    # layout + panel + timeline styling
test/color.test.js
test/wall.test.js
test/collection.test.js
.github/workflows/deploy.yml      # GitHub Pages
Dockerfile                        # Cloud Run (nginx serving dist/)
nginx.conf
package.json
vite.config.js
```

**Data contract (shared by build script and frontend):**

`books.json` — parallel arrays, all length `count`, index = book id, sorted by `(year, title)`:
- `year`: number[] (e.g. 1973..2026)
- `journal`: number[] (id into journals.names)
- `cat`: number[] (0 = spatial statistics, 1 = spatial econometrics)
- `sub`: number[] (0 = n/d, 1 = application, 2 = computational, 3 = theoretical)
- `cited`: number[]
- `title`: string[]
- `authors`: string[]
- `doi`: string[] ("" if absent)

`journals.json` — `{ "names": string[] }`, index = journal id.
`meta.json` — `{ "minYear": n, "maxYear": n, "count": n, "booksPerShelf": 20, "shelvesPerBookcase": 5 }`.

---

## Task 0: Project scaffold

**Files:**
- Create: `package.json`, `vite.config.js`, `.gitignore` (modify), `index.html`, `src/main.js`, `src/styles.css`

- [ ] **Step 1: Create package.json**

```json
{
  "name": "babel",
  "private": true,
  "type": "module",
  "scripts": {
    "data": "python3 scripts/build_data.py",
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview",
    "test": "vitest run"
  },
  "dependencies": {
    "pixi.js": "^8.6.0"
  },
  "devDependencies": {
    "vite": "^6.0.0",
    "vitest": "^2.1.0"
  }
}
```

- [ ] **Step 2: Create vite.config.js**

`base: './'` makes the build work on GitHub Pages under any repo path.

```js
import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  test: { environment: 'node' }
})
```

- [ ] **Step 3: Append source parquet to .gitignore**

Add these lines to `.gitignore` (keep existing entries):

```
data/*.parquet
```

Note: `public/data/*.json` is intentionally NOT ignored — the generated bundle is committed so CI can build without the parquet.

- [ ] **Step 4: Create index.html**

```html
<!doctype html>
<html lang="it">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Babel — biblioteca spatial</title>
    <link rel="stylesheet" href="/src/styles.css" />
  </head>
  <body>
    <div id="app">
      <canvas id="wall"></canvas>
      <aside id="filters"></aside>
      <div id="details" hidden></div>
      <div id="timeline"></div>
      <div id="loading">Carico la biblioteca…</div>
    </div>
    <script type="module" src="/src/main.js"></script>
  </body>
</html>
```

- [ ] **Step 5: Create minimal src/styles.css**

```css
* { box-sizing: border-box; }
html, body, #app { margin: 0; height: 100%; width: 100%; overflow: hidden; background: #1a140d; color: #eee; font-family: system-ui, sans-serif; }
#wall { position: absolute; inset: 0; display: block; }
#loading { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font-size: 18px; }
#filters { position: absolute; top: 12px; left: 12px; background: rgba(20,16,10,.85); padding: 12px; border-radius: 8px; z-index: 5; }
#details { position: absolute; top: 12px; right: 12px; width: 320px; background: rgba(20,16,10,.95); padding: 16px; border-radius: 8px; z-index: 6; }
#timeline { position: absolute; left: 0; right: 0; bottom: 0; height: 64px; background: rgba(20,16,10,.9); display: flex; align-items: center; gap: 12px; padding: 0 16px; z-index: 5; }
```

- [ ] **Step 6: Create placeholder src/main.js**

```js
const loading = document.getElementById('loading')
loading.textContent = 'Scaffold pronto.'
```

- [ ] **Step 7: Install and verify dev server boots**

Run: `npm install && npm run build`
Expected: build completes, creates `dist/` with no errors.

- [ ] **Step 8: Commit**

```bash
git add package.json vite.config.js .gitignore index.html src/main.js src/styles.css
git commit -m "chore: scaffold Vite + PixiJS project"
```

---

## Task 1: Data build script

**Files:**
- Create: `scripts/build_data.py`
- Output: `public/data/books.json`, `public/data/journals.json`, `public/data/meta.json`

- [ ] **Step 1: Write scripts/build_data.py**

```python
#!/usr/bin/env python3
"""Pre-bake data/data.parquet into the static JSON bundle the frontend loads.
Run locally whenever the parquet changes: `python3 scripts/build_data.py`."""
import duckdb, json, os

OUT = os.path.join("public", "data")
os.makedirs(OUT, exist_ok=True)

CAT = {"spatial statistics": 0, "spatial econometrics": 1}
SUB = {"application": 1, "computational": 2, "theoretical": 3}

rows = duckdb.connect().execute("""
    SELECT "Title"        AS title,
           "Year"         AS year,
           "Source title" AS journal,
           COALESCE("Authors", '') AS authors,
           COALESCE("Cited by", 0) AS cited,
           COALESCE(DOI, '')       AS doi,
           spatial_classification  AS cat,
           COALESCE(subcategory_classification, '') AS sub
    FROM 'data/data.parquet'
    WHERE spatial_classification IN ('spatial statistics', 'spatial econometrics')
      AND "Year" IS NOT NULL
    ORDER BY "Year", "Title"
""").fetchall()

names, name_to_id = [], {}
def jid(n):
    n = n or "Unknown"
    if n not in name_to_id:
        name_to_id[n] = len(names); names.append(n)
    return name_to_id[n]

year, journal, cat, sub, cited, title, authors, doi = ([] for _ in range(8))
for t, y, j, a, c, d, k, s in rows:
    title.append(t or ""); year.append(int(y)); journal.append(jid(j))
    authors.append(a); cited.append(int(c)); doi.append(d)
    cat.append(CAT[k]); sub.append(SUB.get((s or "").strip(), 0))

books = {"year": year, "journal": journal, "cat": cat, "sub": sub,
         "cited": cited, "title": title, "authors": authors, "doi": doi}

with open(os.path.join(OUT, "books.json"), "w", encoding="utf-8") as f:
    json.dump(books, f, ensure_ascii=False, separators=(",", ":"))
with open(os.path.join(OUT, "journals.json"), "w", encoding="utf-8") as f:
    json.dump({"names": names}, f, ensure_ascii=False, separators=(",", ":"))
with open(os.path.join(OUT, "meta.json"), "w", encoding="utf-8") as f:
    json.dump({"minYear": min(year), "maxYear": max(year), "count": len(year),
               "booksPerShelf": 20, "shelvesPerBookcase": 5}, f)

print(f"books={len(year)} journals={len(names)} years={min(year)}-{max(year)}")
```

- [ ] **Step 2: Run the build script**

Run: `python3 scripts/build_data.py`
Expected: prints `books=57791 journals=7061 years=1973-2026` and creates the three JSON files.

- [ ] **Step 3: Verify the bundle integrity**

Run:
```bash
python3 -c "import json; b=json.load(open('public/data/books.json')); m=json.load(open('public/data/meta.json')); j=json.load(open('public/data/journals.json')); \
ls={len(v) for v in b.values()}; \
assert len(ls)==1, ls; \
assert list(ls)[0]==m['count'], 'len mismatch'; \
assert min(b['year'])==m['minYear'] and max(b['year'])==m['maxYear']; \
assert max(b['journal'])<len(j['names']); \
assert b['year']==sorted(b['year']), 'not year-sorted'; \
print('OK', m)"
```
Expected: prints `OK {...}` with no AssertionError.

- [ ] **Step 4: Commit (includes generated bundle)**

```bash
git add scripts/build_data.py public/data/books.json public/data/journals.json public/data/meta.json
git commit -m "feat: data build script + baked spatial bundle"
```

---

## Task 2: Journal color (hash hue)

**Files:**
- Create: `src/render/color.js`, `test/color.test.js`

- [ ] **Step 1: Write the failing test**

```js
// test/color.test.js
import { describe, it, expect } from 'vitest'
import { hueFor, journalColor } from '../src/render/color.js'

describe('color', () => {
  it('hue is stable and in [0,360)', () => {
    expect(hueFor(42)).toBe(hueFor(42))
    expect(hueFor(42)).toBeGreaterThanOrEqual(0)
    expect(hueFor(42)).toBeLessThan(360)
  })
  it('journalColor is a 24-bit int and stable per id', () => {
    const c = journalColor(7)
    expect(c).toBe(journalColor(7))
    expect(c).toBeGreaterThanOrEqual(0)
    expect(c).toBeLessThanOrEqual(0xffffff)
  })
  it('different ids usually differ', () => {
    expect(journalColor(1)).not.toBe(journalColor(2))
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run test/color.test.js`
Expected: FAIL — cannot resolve `../src/render/color.js`.

- [ ] **Step 3: Write src/render/color.js**

```js
// Deterministic hue per journal id, rendered to a 24-bit RGB int for PixiJS tint.
export function hueFor(id) {
  return (Math.imul(id, 2654435761) >>> 0) % 360
}

export function journalColor(id) {
  return hslToHex(hueFor(id), 70, 55)
}

function hslToHex(h, s, l) {
  s /= 100; l /= 100
  const k = n => (n + h / 30) % 12
  const a = s * Math.min(l, 1 - l)
  const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  const r = Math.round(f(0) * 255)
  const g = Math.round(f(8) * 255)
  const b = Math.round(f(4) * 255)
  return (r << 16) | (g << 8) | b
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run test/color.test.js`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add src/render/color.js test/color.test.js
git commit -m "feat: journal hash-hue color"
```

---

## Task 3: Wall layout (pure math + hit-test)

**Files:**
- Create: `src/layout/wall.js`, `test/wall.test.js`

- [ ] **Step 1: Write the failing test**

```js
// test/wall.test.js
import { describe, it, expect } from 'vitest'
import {
  BOOKS_PER_BOOKCASE, columnsFor, positionOf, hitTest, bookcaseWidth, bookcaseHeight
} from '../src/layout/wall.js'

describe('wall layout', () => {
  it('one bookcase holds 100 books', () => {
    expect(BOOKS_PER_BOOKCASE).toBe(100)
  })
  it('columnsFor is at least 1 and at most the bookcase count', () => {
    expect(columnsFor(50, 1.7)).toBe(1)        // <100 -> 1 bookcase -> 1 col
    expect(columnsFor(100000, 1.7)).toBeGreaterThan(1)
  })
  it('book 0 sits at top-left of bookcase 0', () => {
    const p = positionOf(0, 4)
    expect(p.x).toBeCloseTo(1)   // BC_PAD
    expect(p.y).toBeCloseTo(0)
  })
  it('book 20 starts the second shelf of bookcase 0', () => {
    const p = positionOf(20, 4)
    expect(p.x).toBeCloseTo(1)
    expect(p.y).toBeCloseTo(6)   // SHELF_H
  })
  it('book 100 starts bookcase 1 (next column)', () => {
    const p0 = positionOf(0, 4)
    const p100 = positionOf(100, 4)
    expect(p100.x).toBeGreaterThan(p0.x)
    expect(p100.y).toBeCloseTo(0)
  })
  it('hitTest is the inverse of positionOf (spine center)', () => {
    const cols = 4
    for (const idx of [0, 5, 19, 20, 99, 100, 257]) {
      const p = positionOf(idx, cols)
      const got = hitTest(p.x + p.w / 2, p.y + p.h / 2, cols, 1000)
      expect(got).toBe(idx)
    }
  })
  it('hitTest returns -1 past the book count', () => {
    const p = positionOf(500, 4)
    expect(hitTest(p.x + 0.5, p.y + 2.5, 4, 300)).toBe(-1)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run test/wall.test.js`
Expected: FAIL — cannot resolve `../src/layout/wall.js`.

- [ ] **Step 3: Write src/layout/wall.js**

```js
// Pure bookshelf geometry in abstract "world units". No rendering here.
export const BOOKS_PER_SHELF = 20
export const SHELVES_PER_BOOKCASE = 5
export const BOOKS_PER_BOOKCASE = BOOKS_PER_SHELF * SHELVES_PER_BOOKCASE // 100

export const SPINE_W = 1
export const SPINE_H = 5
export const SPINE_GAP = 0.2
export const SHELF_H = 6      // SPINE_H + board
export const BC_PAD = 1       // left padding inside a bookcase

const SLOT = SPINE_W + SPINE_GAP

export function bookcaseWidth() { return BOOKS_PER_SHELF * SLOT + BC_PAD * 2 }
export function bookcaseHeight() { return SHELVES_PER_BOOKCASE * SHELF_H + BC_PAD }

// How many bookcases per row so the whole grid roughly matches the viewport aspect.
export function columnsFor(count, viewportAspect) {
  const nbc = Math.max(1, Math.ceil(count / BOOKS_PER_BOOKCASE))
  const cols = Math.round(Math.sqrt(nbc * viewportAspect * bookcaseHeight() / bookcaseWidth()))
  return Math.max(1, Math.min(cols, nbc))
}

// Layout-order index -> spine rect.
export function positionOf(index, cols) {
  const bc = Math.floor(index / BOOKS_PER_BOOKCASE)
  const within = index % BOOKS_PER_BOOKCASE
  const shelf = Math.floor(within / BOOKS_PER_SHELF)
  const pos = within % BOOKS_PER_SHELF
  const bcRow = Math.floor(bc / cols)
  const bcCol = bc % cols
  const x = bcCol * bookcaseWidth() + BC_PAD + pos * SLOT
  const y = bcRow * bookcaseHeight() + shelf * SHELF_H
  return { x, y, w: SPINE_W, h: SPINE_H }
}

// World point -> layout-order index, or -1 if it hits no spine / past `count`.
export function hitTest(wx, wy, cols, count) {
  const bcW = bookcaseWidth(), bcH = bookcaseHeight()
  const bcCol = Math.floor(wx / bcW)
  const bcRow = Math.floor(wy / bcH)
  if (bcCol < 0 || bcCol >= cols || bcRow < 0) return -1
  const lx = wx - bcCol * bcW - BC_PAD
  const pos = Math.floor(lx / SLOT)
  if (pos < 0 || pos >= BOOKS_PER_SHELF) return -1
  if (lx - pos * SLOT > SPINE_W) return -1
  const ly = wy - bcRow * bcH
  const shelf = Math.floor(ly / SHELF_H)
  if (shelf < 0 || shelf >= SHELVES_PER_BOOKCASE) return -1
  if (ly - shelf * SHELF_H > SPINE_H) return -1
  const bc = bcRow * cols + bcCol
  const index = bc * BOOKS_PER_BOOKCASE + shelf * BOOKS_PER_SHELF + pos
  if (index < 0 || index >= count) return -1
  return index
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run test/wall.test.js`
Expected: PASS (7 tests).

- [ ] **Step 5: Commit**

```bash
git add src/layout/wall.js test/wall.test.js
git commit -m "feat: pure bookshelf layout + analytic hit-test"
```

---

## Task 4: Collection model (filters + filtered order + visible count)

**Files:**
- Create: `src/model/collection.js`, `test/collection.test.js`

- [ ] **Step 1: Write the failing test**

```js
// test/collection.test.js
import { describe, it, expect } from 'vitest'
import { createCollection } from '../src/model/collection.js'

// 6 books, pre-sorted by year as the build script guarantees.
const data = {
  year:    [2000, 2000, 2001, 2002, 2002, 2002],
  journal: [0,    1,    0,    1,    0,    1],
  cat:     [0,    1,    0,    1,    0,    1],
  sub:     [1,    2,    1,    3,    1,    2],
  cited:   [0,0,0,0,0,0],
  title:   ['a','b','c','d','e','f'],
  authors: ['','','','','',''],
  doi:     ['','','','','','']
}

describe('collection', () => {
  it('no filter -> identity order', () => {
    const c = createCollection(data)
    expect(c.order()).toEqual([0,1,2,3,4,5])
  })
  it('category filter keeps order contiguous (re-pack)', () => {
    const c = createCollection(data)
    c.setFilter({ cat: 1 })
    expect(c.order()).toEqual([1,3,5])
  })
  it('combined journal+sub filter', () => {
    const c = createCollection(data)
    c.setFilter({ journal: 0, sub: 1 })
    expect(c.order()).toEqual([0,2,4])
  })
  it('visibleCount below first year is 0', () => {
    const c = createCollection(data)
    expect(c.visibleCount(1999)).toBe(0)
  })
  it('visibleCount at maxYear reveals everything', () => {
    const c = createCollection(data)
    expect(c.visibleCount(2002)).toBe(6)
  })
  it('visibleCount at an intermediate year is inclusive', () => {
    const c = createCollection(data)
    expect(c.visibleCount(2000)).toBe(2) // both year-2000 books
    expect(c.visibleCount(2001)).toBe(3)
  })
  it('fractional threshold reveals part of the next year', () => {
    const c = createCollection(data)
    // through 2001 = 3 visible; +50% of the three 2002 books = 3 + 2
    expect(c.visibleCount(2001.5)).toBe(5)
  })
  it('visibleCount respects the active filter', () => {
    const c = createCollection(data)
    c.setFilter({ cat: 1 }) // ids [1,3,5] years [2000,2002,2002]
    expect(c.visibleCount(2000)).toBe(1)
    expect(c.visibleCount(2002)).toBe(3)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run test/collection.test.js`
Expected: FAIL — cannot resolve `../src/model/collection.js`.

- [ ] **Step 3: Write src/model/collection.js**

```js
// Holds the loaded data, the active filter, the filtered (re-packed) order,
// and the timeline-driven visible count. Order stays year-sorted (data is
// pre-sorted), so the revealed set is always a prefix of order().
export function createCollection(data) {
  const n = data.year.length
  const allIds = Array.from({ length: n }, (_, i) => i)
  let order = allIds
  let years = data.year            // years of the current order, ascending

  function setFilter({ journal = null, cat = null, sub = null } = {}) {
    order = allIds.filter(i =>
      (journal == null || data.journal[i] === journal) &&
      (cat == null || data.cat[i] === cat) &&
      (sub == null || data.sub[i] === sub))
    years = order.map(i => data.year[i])
    return order
  }

  // First index in `years` with value >= y (years is ascending).
  function lowerBound(y) {
    let lo = 0, hi = years.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (years[mid] < y) lo = mid + 1; else hi = mid
    }
    return lo
  }

  // threshold may be fractional: integer Y reveals all books with year <= Y;
  // the fractional part reveals that fraction of year (Y+1)'s books.
  function visibleCount(threshold) {
    const yf = Math.floor(threshold)
    const frac = threshold - yf
    const base = lowerBound(yf + 1)        // all books with year <= yf
    if (frac <= 0) return base
    const next = lowerBound(yf + 2)        // all books with year <= yf+1
    return base + Math.round(frac * (next - base))
  }

  return { order: () => order, setFilter, visibleCount, data }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run test/collection.test.js`
Expected: PASS (8 tests).

- [ ] **Step 5: Run the whole suite**

Run: `npm test`
Expected: all tests across color/wall/collection PASS.

- [ ] **Step 6: Commit**

```bash
git add src/model/collection.js test/collection.test.js
git commit -m "feat: collection model with filters + timeline visible-count"
```

---

## Task 5: Data loader

**Files:**
- Create: `src/data/loader.js`

- [ ] **Step 1: Write src/data/loader.js**

```js
// Loads the static bundle. Relative paths so it works under any base on Pages.
export async function loadBundle() {
  const [books, journals, meta] = await Promise.all([
    fetch('./data/books.json').then(r => r.json()),
    fetch('./data/journals.json').then(r => r.json()),
    fetch('./data/meta.json').then(r => r.json())
  ])
  return { books, journalNames: journals.names, meta }
}
```

- [ ] **Step 2: Manual smoke check**

Run: `npm run dev`, open the served URL, in the browser console run:
```js
const r = await fetch('./data/meta.json').then(r => r.json()); console.log(r)
```
Expected: logs `{minYear:1973, maxYear:2026, count:57791, ...}`.

- [ ] **Step 3: Commit**

```bash
git add src/data/loader.js
git commit -m "feat: static bundle loader"
```

---

## Task 6: PixiJS wall renderer (zoom/pan/click)

**Files:**
- Create: `src/render/pixiWall.js`

- [ ] **Step 1: Write src/render/pixiWall.js**

```js
import { Application, Container, Sprite, Texture } from 'pixi.js'
import { positionOf, columnsFor, hitTest, bookcaseWidth, bookcaseHeight } from '../layout/wall.js'
import { journalColor } from './color.js'

// Renders the current filtered order as tinted spines in one WebGL container.
// rebuild() runs on filter/resize (recomputes all positions+colors).
// setVisibleCount() runs every timeline frame (only toggles the changed tail).
export async function createWall(canvas, collection, onPick) {
  const app = new Application()
  await app.init({ canvas, resizeTo: canvas.parentElement, background: '#1a140d', antialias: true })

  const world = new Container()
  app.stage.addChild(world)

  const white = Texture.WHITE
  const sprites = []
  let cols = 1
  let visibleCount = 0

  function aspect() { return app.renderer.width / app.renderer.height }

  function rebuild() {
    const order = collection.order()
    cols = columnsFor(order.length, aspect())
    // grow the sprite pool to fit
    while (sprites.length < order.length) {
      const s = new Sprite(white)
      world.addChild(s)
      sprites.push(s)
    }
    for (let i = 0; i < sprites.length; i++) {
      const s = sprites[i]
      if (i < order.length) {
        const p = positionOf(i, cols)
        s.position.set(p.x, p.y)
        s.width = p.w; s.height = p.h
        s.tint = journalColor(collection.data.journal[order[i]])
        s.visible = i < visibleCount
      } else {
        s.visible = false
      }
    }
    fitToView()
  }

  function setVisibleCount(n) {
    const order = collection.order()
    n = Math.max(0, Math.min(n, order.length))
    const lo = Math.min(visibleCount, n)
    const hi = Math.max(visibleCount, n)
    for (let i = lo; i < hi; i++) sprites[i].visible = i < n
    visibleCount = n
  }

  function fitToView() {
    const order = collection.order()
    const nbc = Math.max(1, Math.ceil(order.length / 100))
    const rows = Math.ceil(nbc / cols)
    const totalW = cols * bookcaseWidth()
    const totalH = rows * bookcaseHeight()
    const scale = Math.min(app.renderer.width / totalW, app.renderer.height / totalH) * 0.95
    world.scale.set(scale)
    world.position.set(
      (app.renderer.width - totalW * scale) / 2,
      (app.renderer.height - totalH * scale) / 2
    )
  }

  // --- interaction: wheel zoom around pointer, drag pan, click pick ---
  let dragging = false, moved = false, lastX = 0, lastY = 0
  canvas.addEventListener('wheel', e => {
    e.preventDefault()
    const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1
    const wx = (e.offsetX - world.x) / world.scale.x
    const wy = (e.offsetY - world.y) / world.scale.y
    world.scale.set(world.scale.x * factor)
    world.position.set(e.offsetX - wx * world.scale.x, e.offsetY - wy * world.scale.y)
  }, { passive: false })

  canvas.addEventListener('pointerdown', e => { dragging = true; moved = false; lastX = e.offsetX; lastY = e.offsetY })
  canvas.addEventListener('pointermove', e => {
    if (!dragging) return
    const dx = e.offsetX - lastX, dy = e.offsetY - lastY
    if (Math.abs(dx) + Math.abs(dy) > 3) moved = true
    world.position.set(world.x + dx, world.y + dy)
    lastX = e.offsetX; lastY = e.offsetY
  })
  canvas.addEventListener('pointerup', e => {
    dragging = false
    if (moved) return
    const wx = (e.offsetX - world.x) / world.scale.x
    const wy = (e.offsetY - world.y) / world.scale.y
    const idx = hitTest(wx, wy, cols, visibleCount)
    if (idx >= 0) onPick(collection.order()[idx])
  })

  window.addEventListener('resize', () => { rebuild() })

  return { rebuild, setVisibleCount, fitToView }
}
```

- [ ] **Step 2: Manual verification deferred to Task 10**

This module is wired and visually verified in Task 10 (it needs main.js + data). No commit-blocking test here.

- [ ] **Step 3: Commit**

```bash
git add src/render/pixiWall.js
git commit -m "feat: PixiJS wall renderer with zoom/pan/click"
```

---

## Task 7: Details panel

**Files:**
- Create: `src/ui/details.js`

- [ ] **Step 1: Write src/ui/details.js**

```js
// Renders the details panel for a picked book id.
const CAT = ['spatial statistics', 'spatial econometrics']
const SUB = ['—', 'application', 'computational', 'theoretical']

export function createDetails(el, data, journalNames) {
  function show(id) {
    const doi = data.doi[id]
    const link = doi
      ? `<a href="https://doi.org/${doi}" target="_blank" rel="noopener">Apri il paper (DOI)</a>`
      : '<span style="opacity:.6">DOI non disponibile</span>'
    el.innerHTML = `
      <button id="details-close" style="float:right">✕</button>
      <h3 style="margin:0 24px 8px 0">${escape(data.title[id])}</h3>
      <p style="margin:4px 0;opacity:.85">${escape(data.authors[id])}</p>
      <p style="margin:4px 0"><b>${escape(journalNames[data.journal[id]])}</b> · ${data.year[id]}</p>
      <p style="margin:4px 0;opacity:.85">${CAT[data.cat[id]]} · ${SUB[data.sub[id]]} · ${data.cited[id]} citazioni</p>
      <p style="margin:10px 0 0">${link}</p>`
    el.hidden = false
    el.querySelector('#details-close').onclick = () => { el.hidden = true }
  }
  return { show }
}

function escape(s) {
  return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
}
```

- [ ] **Step 2: Commit**

```bash
git add src/ui/details.js
git commit -m "feat: book details panel with DOI link"
```

---

## Task 8: Filters (journal autocomplete + category + subcategory)

**Files:**
- Create: `src/ui/filters.js`

- [ ] **Step 1: Write src/ui/filters.js**

```js
// Builds the filter controls and calls onChange({journal, cat, sub}) with ids
// (or null) whenever a control changes.
export function createFilters(el, journalNames, onChange) {
  const state = { journal: null, cat: null, sub: null }

  el.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:8px;min-width:240px">
      <strong>Babel</strong>
      <label>Rivista
        <input id="f-journal" list="f-journal-list" placeholder="tutte" autocomplete="off" />
        <datalist id="f-journal-list"></datalist>
      </label>
      <label>Categoria
        <select id="f-cat">
          <option value="">tutte</option>
          <option value="0">spatial statistics</option>
          <option value="1">spatial econometrics</option>
        </select>
      </label>
      <label>Sottocategoria
        <select id="f-sub">
          <option value="">tutte</option>
          <option value="1">application</option>
          <option value="2">computational</option>
          <option value="3">theoretical</option>
        </select>
      </label>
    </div>`

  // Datalist is populated lazily as the user types (7k entries is too many at once).
  const journalInput = el.querySelector('#f-journal')
  const datalist = el.querySelector('#f-journal-list')
  const lowered = journalNames.map(n => n.toLowerCase())

  journalInput.addEventListener('input', () => {
    const q = journalInput.value.trim().toLowerCase()
    datalist.innerHTML = ''
    if (q.length >= 2) {
      let added = 0
      for (let i = 0; i < journalNames.length && added < 20; i++) {
        if (lowered[i].includes(q)) {
          const o = document.createElement('option'); o.value = journalNames[i]; datalist.appendChild(o); added++
        }
      }
    }
    const exact = journalNames.indexOf(journalInput.value)
    state.journal = exact >= 0 ? exact : null
    onChange({ ...state })
  })

  el.querySelector('#f-cat').addEventListener('change', e => {
    state.cat = e.target.value === '' ? null : Number(e.target.value); onChange({ ...state })
  })
  el.querySelector('#f-sub').addEventListener('change', e => {
    state.sub = e.target.value === '' ? null : Number(e.target.value); onChange({ ...state })
  })

  return state
}
```

- [ ] **Step 2: Commit**

```bash
git add src/ui/filters.js
git commit -m "feat: filters (journal autocomplete, category, subcategory)"
```

---

## Task 9: Timeline (play/pause/scrub)

**Files:**
- Create: `src/ui/timeline.js`

- [ ] **Step 1: Write src/ui/timeline.js**

```js
// Timeline with play/pause and a scrubbable range. Reports the current
// (fractional) year threshold via onThreshold(t). Starts at maxYear (all shown).
export function createTimeline(el, meta, onThreshold) {
  const { minYear, maxYear } = meta
  el.innerHTML = `
    <button id="tl-play">▶</button>
    <input id="tl-range" type="range" min="${minYear - 1}" max="${maxYear}" step="0.05" value="${maxYear}" style="flex:1" />
    <span id="tl-year" style="min-width:48px;text-align:right">${maxYear}</span>`

  const playBtn = el.querySelector('#tl-play')
  const range = el.querySelector('#tl-range')
  const label = el.querySelector('#tl-year')
  let playing = false
  let raf = 0
  let last = 0

  function emit(t) {
    range.value = t
    label.textContent = Math.floor(t < minYear ? minYear : t)
    onThreshold(t)
  }

  function tick(now) {
    if (!playing) return
    const dt = (now - last) / 1000
    last = now
    let t = Number(range.value) + dt * ((maxYear - minYear) / 20) // full sweep ~20s
    if (t >= maxYear) { t = maxYear; stop() }
    emit(t)
    if (playing) raf = requestAnimationFrame(tick)
  }

  function play() {
    if (Number(range.value) >= maxYear) emit(minYear - 1) // restart from empty
    playing = true; playBtn.textContent = '⏸'; last = performance.now()
    raf = requestAnimationFrame(tick)
  }
  function stop() { playing = false; playBtn.textContent = '▶'; cancelAnimationFrame(raf) }

  playBtn.addEventListener('click', () => (playing ? stop() : play()))
  range.addEventListener('input', () => { stop(); emit(Number(range.value)) })

  emit(maxYear) // initial: everything visible
  return { stop }
}
```

- [ ] **Step 2: Commit**

```bash
git add src/ui/timeline.js
git commit -m "feat: growth timeline with play/pause/scrub"
```

---

## Task 10: Wire everything in main.js + visual verification

**Files:**
- Modify: `src/main.js`

- [ ] **Step 1: Write src/main.js**

```js
import { loadBundle } from './data/loader.js'
import { createCollection } from './model/collection.js'
import { createWall } from './render/pixiWall.js'
import { createDetails } from './ui/details.js'
import { createFilters } from './ui/filters.js'
import { createTimeline } from './ui/timeline.js'

const $ = id => document.getElementById(id)

async function boot() {
  const { books, journalNames, meta } = await loadBundle()
  const collection = createCollection(books)
  const details = createDetails($('details'), books, journalNames)

  const wall = await createWall($('wall'), collection, id => details.show(id))

  let threshold = meta.maxYear
  function refreshVisible() { wall.setVisibleCount(collection.visibleCount(threshold)) }

  createFilters($('filters'), journalNames, f => {
    collection.setFilter(f)
    wall.rebuild()
    refreshVisible()
  })

  createTimeline($('timeline'), meta, t => { threshold = t; refreshVisible() })

  wall.rebuild()
  refreshVisible()
  $('loading').hidden = true
}

boot().catch(err => { console.error(err); $('loading').textContent = 'Errore di caricamento.' })
```

- [ ] **Step 2: Run the app**

Run: `npm run dev` and open the served URL.
Expected:
- The whole wall of ~578 bookcases is visible and fits the screen, colorful spines.
- Mouse wheel zooms; you can read individual spines when zoomed in.
- Clicking a spine opens the details panel with a working DOI link.
- Selecting category "spatial econometrics" re-packs the wall to a smaller set.
- Pressing ▶ empties the wall then grows it year by year; the range scrubs manually.

- [ ] **Step 3: Verify with the run/preview skill**

Use the `run` skill (or Claude Preview MCP) to load the dev URL, take a screenshot, and confirm the wall renders, a click shows details, and the timeline animates. Capture a screenshot as evidence.

- [ ] **Step 4: Commit**

```bash
git add src/main.js
git commit -m "feat: wire wall + filters + timeline + details"
```

---

## Task 11: GitHub Pages deployment

**Files:**
- Create: `.github/workflows/deploy.yml`

- [ ] **Step 1: Write .github/workflows/deploy.yml**

```yaml
name: Deploy to GitHub Pages
on:
  push:
    branches: [main]
  workflow_dispatch:
permissions:
  contents: read
  pages: write
  id-token: write
concurrency:
  group: pages
  cancel-in-progress: true
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20, cache: npm }
      - run: npm ci
      - run: npm run build
      - uses: actions/upload-pages-artifact@v3
        with: { path: dist }
  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - id: deployment
        uses: actions/deploy-pages@v4
```

Note: the workflow does NOT run `npm run data` — it builds from the committed `public/data/*.json`. Re-run `npm run data` locally and commit when the parquet changes.

- [ ] **Step 2: Verify build output locally matches what CI does**

Run: `npm ci && npm run build && ls dist/data`
Expected: `dist/data` contains `books.json`, `journals.json`, `meta.json`.

- [ ] **Step 3: Commit**

```bash
git add .github/workflows/deploy.yml
git commit -m "ci: GitHub Pages deploy workflow"
```

---

## Task 12: Cloud Run option (nginx static)

**Files:**
- Create: `Dockerfile`, `nginx.conf`

- [ ] **Step 1: Write Dockerfile**

```dockerfile
FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]
```

- [ ] **Step 2: Write nginx.conf**

Cloud Run requires listening on `$PORT` (default 8080).

```nginx
server {
  listen 8080;
  root /usr/share/nginx/html;
  index index.html;
  location / { try_files $uri $uri/ /index.html; }
  types {
    application/json json;
    application/javascript js;
    text/html html;
    text/css css;
  }
}
```

- [ ] **Step 3: Verify the image builds and serves**

Run:
```bash
docker build -t babel . && docker run --rm -d -p 8080:8080 --name babel babel && sleep 2 && curl -sI localhost:8080 | head -1 && curl -s localhost:8080/data/meta.json | head -c 80 && docker stop babel
```
Expected: `HTTP/1.1 200 OK` and the first bytes of `meta.json`.

- [ ] **Step 4: Commit**

```bash
git add Dockerfile nginx.conf
git commit -m "feat: Cloud Run nginx static deployment"
```

---

## Self-Review

**Spec coverage check:**
- Visualizzazione biblioteca / scaffali → Tasks 3, 6 ✓
- Parquet come fonte → Task 1 ✓
- JavaScript, deploy Pages/Cloud Run → Tasks 0, 11, 12 ✓
- Tutti visibili al load, zoom cronologico → Tasks 6 (fitToView, zoom), 4 (year-sorted order) ✓
- Copertina colorata per rivista → Task 2 ✓
- Filtro rivista + categoria (+ sottocategoria) → Task 8 ✓
- Click → dettagli + link DOI → Task 7 ✓
- Timeline play/stop/scroll, crescita → Task 9 ✓
- Re-pack su filtro → Task 4 (filtered order) + Task 6 (rebuild) ✓
- Gestione dati per velocità (bundle magro, no abstract) → Task 1 ✓

**Type consistency:** `collection.order()`, `collection.visibleCount()`, `collection.data`, `wall.rebuild()`, `wall.setVisibleCount()`, `details.show(id)` are used consistently across Tasks 4, 6, 7, 10. Layout exports (`positionOf`, `columnsFor`, `hitTest`, `bookcaseHeight`) match between Tasks 3 and 6.

**Placeholder scan:** No "TBD"/"TODO"/"add error handling"-style placeholders. Every code step contains complete, runnable code.
