// Holds the loaded data, the active filter, the filtered (re-packed) order,
// and the timeline-driven visible count. Order stays year-sorted (data is
// pre-sorted), so the revealed set is always a prefix of order().
export function createCollection(data) {
  const n = data.year.length
  const allIds = Array.from({ length: n }, (_, i) => i)
  let order = allIds
  let years = data.year            // years of the current order, ascending
  let haystack = null              // lowercased "title authors" per id, built on first search

  function setFilter({ journal = null, cat = null, sub = null, query = null } = {}) {
    const q = query && query.trim() ? query.trim().toLowerCase() : null
    if (q && !haystack) {
      haystack = data.title.map((t, i) => ((t || '') + ' ' + (data.authors[i] || '')).toLowerCase())
    }
    order = allIds.filter(i =>
      (journal == null || data.journal[i] === journal) &&
      (cat == null || data.cat[i] === cat) &&
      (sub == null || data.sub[i] === sub) &&
      (q == null || haystack[i].includes(q)))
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
