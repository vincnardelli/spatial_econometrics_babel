// Renders the details panel for a picked book id.
const CAT = ['spatial statistics', 'spatial econometrics']
const SUB = ['—', 'application', 'computational', 'theoretical']

export function createDetails(el, data, journalNames) {
  function show(id) {
    const doi = data.doi[id]
    const link = doi
      ? `<a href="https://doi.org/${escape(doi)}" target="_blank" rel="noopener">Apri il paper (DOI)</a>`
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
