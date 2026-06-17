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
