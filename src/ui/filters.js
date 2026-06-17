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
      <div id="f-cat" class="checks"></div>
      <label>Subcategory</label>
      <div id="f-sub" class="checks"></div>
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

  const catGroup = buildChecks(el.querySelector('#f-cat'), CATEGORIES, vals => {
    state.cats = vals.length ? vals : null; onChange({ ...state })
  })
  const subGroup = buildChecks(el.querySelector('#f-sub'), SUBCATEGORIES, vals => {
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

// A checkbox group with a leading "All". "All" checked (or nothing checked)
// means no filter. Checking a value clears "All"; clearing all values restores it.
function buildChecks(host, options, onChange) {
  host.innerHTML =
    `<label class="chk"><input type="checkbox" value="all" checked /> All</label>` +
    options.map(o => `<label class="chk"><input type="checkbox" value="${o.value}" /> ${o.label}</label>`).join('')

  const all = host.querySelector('input[value="all"]')
  const boxes = [...host.querySelectorAll('input:not([value="all"])')]

  function selected() { return boxes.filter(b => b.checked).map(b => Number(b.value)) }

  host.addEventListener('change', e => {
    if (e.target === all) {
      if (all.checked) boxes.forEach(b => (b.checked = false))
      else if (!selected().length) all.checked = true // can't uncheck All with nothing else
    } else {
      all.checked = false
      if (!selected().length) all.checked = true
    }
    onChange(all.checked ? [] : selected())
  })

  return {
    reset() { all.checked = true; boxes.forEach(b => (b.checked = false)) }
  }
}

function esc(s) {
  return String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))
}
