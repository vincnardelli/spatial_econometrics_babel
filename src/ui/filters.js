import { createAutocomplete } from './autocomplete.js'

const CATEGORIES = [
  { value: 0, label: 'spatial statistics' },
  { value: 1, label: 'spatial econometrics' }
]
const SUBCATEGORIES = [
  { value: 1, label: 'application' },
  { value: 2, label: 'computational' },
  { value: 3, label: 'theoretical' }
]

// Builds journal (searchable, all journals by publication count) + category and
// subcategory multi-selects. Calls onChange({journal, cats, subs}) on any change.
// `journalsSorted` is [{id, name, count}] in descending count order.
export function createFilters(el, journalsSorted, onChange) {
  const state = { journal: null, cats: null, subs: null }
  const lowered = journalsSorted.map(j => j.name.toLowerCase())

  el.innerHTML = `
    <div>
      <label>Journal</label>
      <div id="f-journal" class="field"></div>
      <label>Category</label>
      <div id="f-cat" class="tags"></div>
      <label>Subcategory</label>
      <div id="f-sub" class="tags"></div>
    </div>`

  const journalAc = createAutocomplete(el.querySelector('#f-journal'), {
    placeholder: 'all journals',
    getItems: q => {
      const query = q.trim().toLowerCase()
      const pool = query
        ? journalsSorted.filter((_, i) => lowered[i].includes(query))
        : journalsSorted
      return pool.slice(0, 40)
    },
    renderItem: j => `<span class="ac-name">${esc(j.name)}</span><span class="ac-count">${j.count}</span>`,
    valueOf: j => j.name,
    onSelect: j => { state.journal = j.id; onChange({ ...state }) },
    onClear: () => { state.journal = null; onChange({ ...state }) }
  })

  const catGroup = buildTags(el.querySelector('#f-cat'), CATEGORIES, vals => {
    state.cats = vals.length ? vals : null; onChange({ ...state })
  })
  const subGroup = buildTags(el.querySelector('#f-sub'), SUBCATEGORIES, vals => {
    state.subs = vals.length ? vals : null; onChange({ ...state })
  })

  function reset() {
    journalAc.clear()
    catGroup.reset()
    subGroup.reset()
    state.journal = null; state.cats = null; state.subs = null
    onChange({ ...state })
  }

  return { reset }
}

// A tag/tile group with a leading "All". "All" active (or nothing active) means
// no filter. Activating a value clears "All"; clearing all values restores it.
function buildTags(host, options, onChange) {
  host.innerHTML =
    `<button type="button" class="tag active" data-v="all">All</button>` +
    options.map(o => `<button type="button" class="tag" data-v="${o.value}">${o.label}</button>`).join('')

  const all = host.querySelector('[data-v="all"]')
  const tags = [...host.querySelectorAll('.tag:not([data-v="all"])')]

  function selected() { return tags.filter(t => t.classList.contains('active')).map(t => Number(t.dataset.v)) }

  host.addEventListener('click', e => {
    const t = e.target.closest('.tag')
    if (!t) return
    if (t === all) {
      all.classList.add('active'); tags.forEach(x => x.classList.remove('active'))
    } else {
      t.classList.toggle('active')
      const sel = selected()
      all.classList.toggle('active', sel.length === 0)
    }
    onChange(all.classList.contains('active') ? [] : selected())
  })

  return {
    reset() { all.classList.add('active'); tags.forEach(t => t.classList.remove('active')) }
  }
}

function esc(s) {
  return String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))
}
