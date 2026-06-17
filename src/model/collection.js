// Holds the loaded data, the active filter, the filtered (re-packed) order,
// and the timeline-driven visible count. Order stays year-sorted (data is
// pre-sorted), so the revealed set is always a prefix of order().
export function createCollection(data) {
  const n = data.year.length
  const allIds = Array.from({ length: n }, (_, i) => i)
  let order = allIds
  let years = data.year            // years of the current order, ascending
  let haystack = null              // lowercased "title authors" per id, built on first search

  function ensureHaystack() {
    if (!haystack) {
      haystack = data.title.map((t, i) => ((t || '') + ' ' + (data.authors[i] || '')).toLowerCase())
    }
  }

  // journal: single id or null. cats/subs: arrays of ids; null/empty means "all".
  function setFilter({ journal = null, cats = null, subs = null } = {}) {
    const catSet = cats && cats.length ? new Set(cats) : null
    const subSet = subs && subs.length ? new Set(subs) : null
    order = allIds.filter(i =>
      (journal == null || data.journal[i] === journal) &&
      (catSet == null || catSet.has(data.cat[i])) &&
      (subSet == null || subSet.has(data.sub[i])))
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

  // Substring search over title + authors (across the whole library, ignoring
  // the active filter). Returns up to `limit` lightweight records.
  function search(query, limit = 12) {
    const q = (query || '').trim().toLowerCase()
    if (q.length < 2) return []
    ensureHaystack()
    const out = []
    for (let i = 0; i < n && out.length < limit; i++) {
      if (haystack[i].includes(q)) {
        out.push({ id: i, title: data.title[i], authors: data.authors[i], year: data.year[i] })
      }
    }
    return out
  }

  // Position of book `id` in the current order, or -1 if filtered out.
  function indexOfId(id) { return order.indexOf(id) }

  return { order: () => order, setFilter, visibleCount, search, indexOfId, data }
}
