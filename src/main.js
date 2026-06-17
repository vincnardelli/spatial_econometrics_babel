import { loadBundle } from './data/loader.js'
import { createCollection } from './model/collection.js'
import { createWall } from './render/pixiWall.js'
import { createDetails } from './ui/details.js'
import { createFilters } from './ui/filters.js'
import { createTimeline } from './ui/timeline.js'

const $ = id => document.getElementById(id)

const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))

async function boot() {
  const { books, journalNames, meta } = await loadBundle()
  const collection = createCollection(books)
  const details = createDetails($('details'), books, journalNames)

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

  // Counter of currently-visible (filtered + revealed) articles.
  const counterNum = $('counter-num')
  let threshold = meta.maxYear
  function refreshVisible() {
    const n = collection.visibleCount(threshold)
    wall.setVisibleCount(n)
    counterNum.textContent = n.toLocaleString('it-IT')
  }

  // Build the sprite pool BEFORE the timeline: createTimeline emits its initial
  // threshold synchronously, which calls refreshVisible -> setVisibleCount, so the
  // sprites must already exist.
  wall.rebuild()

  createFilters($('filters'), journalNames, f => {
    collection.setFilter(f)
    wall.rebuild()
    refreshVisible()
  })

  createTimeline($('timeline'), meta, t => { threshold = t; refreshVisible() })

  refreshVisible()
  $('loading').hidden = true
}

boot().catch(err => { console.error(err); $('loading').textContent = 'Errore di caricamento.' })
