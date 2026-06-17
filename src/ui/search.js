import { createAutocomplete } from './autocomplete.js'

// Paper search: as you type, suggests matching papers; selecting one calls
// onSelect(id) so the view can fly to that book. Does not filter the wall.
export function createSearch(host, collection, onSelect) {
  return createAutocomplete(host, {
    placeholder: 'author or title',
    getItems: q => collection.search(q, 12),
    renderItem: p =>
      `<div class="ac-paper-title">${esc(p.title)}</div>` +
      `<div class="ac-paper-meta">${esc(p.authors)} · ${p.year}</div>`,
    valueOf: () => '',                 // clear the box after jumping to a paper
    onSelect: p => onSelect(p.id)
  })
}

function esc(s) {
  return String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))
}
