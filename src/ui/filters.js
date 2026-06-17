// Builds the filter controls and calls onChange({journal, cat, sub, query})
// whenever a control changes. `query` filters by author/title substring.
export function createFilters(el, journalNames, onChange) {
  const state = { journal: null, cat: null, sub: null, query: null }

  el.innerHTML = `
    <div>
      <label>Cerca
        <input id="f-search" type="search" placeholder="autore o titolo" autocomplete="off" />
      </label>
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

  el.querySelector('#f-search').addEventListener('input', e => {
    const v = e.target.value.trim()
    state.query = v ? v : null; onChange({ ...state })
  })
  el.querySelector('#f-cat').addEventListener('change', e => {
    state.cat = e.target.value === '' ? null : Number(e.target.value); onChange({ ...state })
  })
  el.querySelector('#f-sub').addEventListener('change', e => {
    state.sub = e.target.value === '' ? null : Number(e.target.value); onChange({ ...state })
  })

  return state
}
