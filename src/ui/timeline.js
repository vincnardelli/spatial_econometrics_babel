// Timeline with play/pause and a scrubbable range. Reports the current
// (fractional) year threshold via onThreshold(t). Starts at maxYear (all shown).
export function createTimeline(el, meta, onThreshold) {
  const { minYear, maxYear } = meta
  el.innerHTML = `
    <button id="tl-play">▶</button>
    <input id="tl-range" type="range" min="${minYear - 1}" max="${maxYear}" step="0.05" value="${maxYear}" style="flex:1" />
    <span id="tl-year" style="min-width:48px;text-align:right">${maxYear}</span>`

  const playBtn = el.querySelector('#tl-play')
  const range = el.querySelector('#tl-range')
  const label = el.querySelector('#tl-year')
  let playing = false
  let raf = 0
  let last = 0

  function emit(t) {
    range.value = t
    label.textContent = Math.floor(t < minYear ? minYear : t)
    onThreshold(t)
  }

  function tick(now) {
    if (!playing) return
    const dt = (now - last) / 1000
    last = now
    let t = Number(range.value) + dt * ((maxYear - minYear) / 20) // full sweep ~20s
    if (t >= maxYear) { t = maxYear; stop() }
    emit(t)
    if (playing) raf = requestAnimationFrame(tick)
  }

  function play() {
    if (Number(range.value) >= maxYear) emit(minYear - 1) // restart from empty
    playing = true; playBtn.textContent = '⏸'; last = performance.now()
    raf = requestAnimationFrame(tick)
  }
  function stop() { playing = false; playBtn.textContent = '▶'; cancelAnimationFrame(raf) }

  playBtn.addEventListener('click', () => (playing ? stop() : play()))
  range.addEventListener('input', () => { stop(); emit(Number(range.value)) })

  emit(maxYear) // initial: everything visible
  return { stop, toEnd() { stop(); emit(maxYear) } }
}
