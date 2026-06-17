// A generic text input with a suggestion dropdown.
// opts: { placeholder, getItems(query)->items, renderItem(item)->html,
//         valueOf(item)->string (input value on select), onSelect(item), onClear() }
export function createAutocomplete(host, opts) {
  host.classList.add('ac')
  host.innerHTML = `<input class="ac-input" type="text" placeholder="${opts.placeholder || ''}" autocomplete="off" />
                    <div class="ac-list" hidden></div>`
  const input = host.querySelector('.ac-input')
  const list = host.querySelector('.ac-list')
  let items = []

  function open() {
    items = opts.getItems(input.value) || []
    if (!items.length) { list.hidden = true; return }
    list.innerHTML = items.map((it, i) => `<div class="ac-item" data-i="${i}">${opts.renderItem(it)}</div>`).join('')
    list.scrollTop = 0
    list.hidden = false
  }
  function close() { list.hidden = true }

  function pick(i) {
    const it = items[i]
    if (!it) return
    input.value = opts.valueOf ? opts.valueOf(it) : ''
    close()
    opts.onSelect(it)
  }

  input.addEventListener('focus', open)
  input.addEventListener('input', () => {
    if (!input.value.trim() && opts.onClear) opts.onClear()
    open()
  })
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter' && items.length) { e.preventDefault(); pick(0) }
    else if (e.key === 'Escape') { close(); input.blur() }
  })
  // mousedown (not click) so it fires before the input's blur closes the list.
  list.addEventListener('mousedown', e => {
    const el = e.target.closest('.ac-item')
    if (!el) return
    e.preventDefault()
    pick(Number(el.dataset.i))
  })
  input.addEventListener('blur', () => setTimeout(close, 150))

  return {
    clear() { input.value = ''; close() },
    setValue(v) { input.value = v }
  }
}
