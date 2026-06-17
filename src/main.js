import { loadBundle } from './data/loader.js'
import { createCollection } from './model/collection.js'
import { createWall } from './render/pixiWall.js'
import { createDetails } from './ui/details.js'
import { createFilters } from './ui/filters.js'
import { createSearch } from './ui/search.js'
import { createTimeline } from './ui/timeline.js'

const $ = id => document.getElementById(id)

const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))

async function boot() {
  const { books, journalNames, meta } = await loadBundle()
  const collection = createCollection(books)
  const details = createDetails($('details'), books, journalNames)

  // Journals ordered by publication count (descending) for the journal filter.
  const counts = new Array(journalNames.length).fill(0)
  for (const j of books.journal) counts[j]++
  const journalsSorted = journalNames
    .map((name, id) => ({ id, name, count: counts[id] }))
    .sort((a, b) => b.count - a.count)

  // Hover tooltip: title, authors, year.
  const tip = $('tooltip')
  function showTip(id, x, y) {
    if (id == null) { tip.hidden = true; return }
    tip.innerHTML = `<div class="tt-title">${esc(books.title[id])}</div>` +
      `<div class="tt-meta">${esc(books.authors[id])} · ${books.year[id]}</div>`
    tip.style.left = Math.min(x + 14, window.innerWidth - 340) + 'px'
    tip.style.top = (y + 16) + 'px'
    tip.hidden = false
  }

  const wall = await createWall($('wall'), collection, id => details.show(id), showTip)

  // Counter of currently-visible (filtered + revealed) papers.
  const counterNum = $('counter-num')
  let threshold = meta.maxYear
  function refreshVisible() {
    const n = collection.visibleCount(threshold)
    wall.setVisibleCount(n)
    counterNum.textContent = n.toLocaleString('en-US')
  }

  // Build the sprite pool BEFORE the timeline: createTimeline emits its initial
  // threshold synchronously, which calls refreshVisible -> setVisibleCount, so the
  // sprites must already exist.
  wall.rebuild()

  const filters = createFilters($('filters'), journalsSorted, f => {
    collection.setFilter(f)
    wall.rebuild()
    refreshVisible()
  })

  const timeline = createTimeline($('timeline'), meta, t => { threshold = t; refreshVisible() })

  // Mobile: the controls live in a bottom sheet toggled from the top bar.
  const appEl = $('app')
  const closeSheet = () => appEl.classList.remove('sheet-open')
  $('filters-toggle').addEventListener('click', () => appEl.classList.toggle('sheet-open'))
  $('backdrop').addEventListener('click', closeSheet)

  // Paper search: jump to the selected paper. Clear filters and reveal all so the
  // paper is guaranteed visible, then fly the camera to it and open its details.
  createSearch($('search'), collection, id => {
    filters.reset()        // -> setFilter({}) + rebuild + refreshVisible
    timeline.toEnd()       // threshold = maxYear -> refreshVisible (all revealed)
    closeSheet()           // mobile: reveal the library so the fly-to is visible
    wall.focusBook(id)
    details.show(id)
  })

  refreshVisible()
  $('loading').hidden = true
}

boot().catch(err => { console.error(err); $('loading').textContent = 'Loading error.' })
