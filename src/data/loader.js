// Loads the static bundle. Relative paths so it works under any base on Pages.
export async function loadBundle() {
  const [books, journals, meta] = await Promise.all([
    fetch('./data/books.json').then(r => r.json()),
    fetch('./data/journals.json').then(r => r.json()),
    fetch('./data/meta.json').then(r => r.json())
  ])
  return { books, journalNames: journals.names, meta }
}
