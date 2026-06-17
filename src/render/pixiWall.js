import { Application, Container, Graphics, GraphicsContext, Sprite, Texture } from 'pixi.js'
import {
  positionOf, columnsFor, hitTest, bookcaseWidth, bookcaseHeight,
  SPINE_W, SPINE_H, SHELF_H, SHELVES_PER_BOOKCASE
} from '../layout/wall.js'
import { journalColor } from './color.js'

// White room, SEA-navy bookcases.
const BG = '#ffffff'
const BACK_PANEL = 0x16285a
const BOARD = 0x274884
const BOARD_HI = 0x4a6fb0   // lit top edge of a shelf board
const BOARD_LO = 0x0d1c44   // shadow under a shelf board
const FRAME = 0x1d3263      // bookcase uprights

// Renders the current filtered order as realistic book spines on SEA-styled
// bookcases. Bookcases and books appear together as the timeline reveals them.
// rebuild() runs on filter/resize; setVisibleCount() runs every timeline frame
// and only toggles the changed tail of books AND bookcases.
export async function createWall(canvas, collection, onPick, onHover) {
  const app = new Application()
  await app.init({ canvas, resizeTo: canvas.parentElement, background: BG, antialias: true })

  const world = new Container()
  app.stage.addChild(world)

  const casesLayer = new Container()   // bookcase structure, behind the books
  const booksLayer = new Container()
  const marker = new Graphics()        // highlight ring around a focused book
  world.addChild(casesLayer)
  world.addChild(booksLayer)
  world.addChild(marker)

  const caseCtx = buildCaseContext()   // shared geometry: one bookcase, instanced N times
  const spineTex = makeSpineTexture()
  const cases = []
  const sprites = []
  let cols = 1
  let visibleCount = 0
  let visibleCases = 0
  let anim = 0                         // active fly-to animation frame

  function aspect() { return app.renderer.width / app.renderer.height }

  function rebuild() {
    const order = collection.order()
    const nbc = Math.max(1, Math.ceil(order.length / 100))
    while (cases.length < nbc) {
      const g = new Graphics(caseCtx)   // shares caseCtx geometry — cheap
      casesLayer.addChild(g)
      cases.push(g)
    }
    while (sprites.length < order.length) {
      const s = new Sprite(spineTex)
      booksLayer.addChild(s)
      sprites.push(s)
    }
    marker.clear()        // layout changed — drop any previous highlight
    relayout()
  }

  // Lay out every bookcase and spine for a column count chosen from the VISIBLE
  // set, so the visible library is a near-square block that fills the screen.
  // Run only when the column count changes (filter/resize/growth crossing a step).
  function relayout() {
    const order = collection.order()
    cols = columnsFor(visibleCount || order.length, aspect())
    const bcW = bookcaseWidth(), bcH = bookcaseHeight()
    const nbc = Math.max(1, Math.ceil(order.length / 100))
    for (let b = 0; b < cases.length; b++) {
      if (b < nbc) {
        cases[b].position.set((b % cols) * bcW, Math.floor(b / cols) * bcH)
        cases[b].visible = b < visibleCases
      } else cases[b].visible = false
    }
    for (let i = 0; i < sprites.length; i++) {
      const s = sprites[i]
      if (i < order.length) {
        const p = positionOf(i, cols)
        const id = order[i]
        const w = SPINE_W * (0.74 + rnd(id, 0x1111) * 0.26)
        const h = SPINE_H * (0.82 + rnd(id, 0x2222) * 0.18)
        s.width = w; s.height = h
        s.position.set(p.x + (SPINE_W - w) / 2, p.y + (SPINE_H - h)) // bottom-aligned on the board
        s.tint = variedTint(journalColor(collection.data.journal[id]), id)
        s.visible = i < visibleCount
      } else {
        s.visible = false
      }
    }
    fitToView()
  }

  // Smoothly fly the camera to a book and ring it. Reveals it if hidden.
  function focusBook(id) {
    const idx = collection.order().indexOf(id)
    if (idx < 0) return
    if (idx >= visibleCount) setVisibleCount(idx + 1)
    const p = positionOf(idx, cols)
    const cx = p.x + SPINE_W / 2, cy = p.y + SPINE_H / 2
    const ts = app.renderer.height / (SHELF_H * 9)     // ~9 shelves tall
    const tx = app.renderer.width / 2 - cx * ts
    const ty = app.renderer.height / 2 - cy * ts

    marker.clear()
    marker.rect(p.x - 0.6, p.y - 0.6, SPINE_W + 1.2, SPINE_H + 1.2).stroke({ width: 0.45, color: 0x2456b8 })

    const s0 = world.scale.x, x0 = world.x, y0 = world.y
    const start = performance.now(), dur = 650
    cancelAnimationFrame(anim)
    const step = now => {
      const t = Math.min(1, (now - start) / dur)
      const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2   // easeInOutCubic
      world.scale.set(s0 + (ts - s0) * e)
      world.position.set(x0 + (tx - x0) * e, y0 + (ty - y0) * e)
      if (t < 1) anim = requestAnimationFrame(step)
    }
    anim = requestAnimationFrame(step)
  }

  function setVisibleCount(n) {
    const order = collection.order()
    n = Math.max(0, Math.min(n, order.length))
    const lo = Math.min(visibleCount, n), hi = Math.max(visibleCount, n)
    for (let i = lo; i < hi; i++) sprites[i].visible = i < n
    const nc = Math.ceil(n / 100)
    const clo = Math.min(visibleCases, nc), chi = Math.max(visibleCases, nc)
    for (let b = clo; b < chi; b++) if (cases[b]) cases[b].visible = b < nc
    visibleCount = n; visibleCases = nc
    // Reflow only when the square-ish column count changes; otherwise just re-fit.
    if (columnsFor(n || order.length, aspect()) !== cols) relayout()
    else fitToView()
  }

  // Fit the camera to the currently-visible block (a near-square grid of cols x
  // rows bookcases): few books fill the screen zoomed in; the camera zooms out
  // as the block grows.
  function fitToView() {
    const bcW = bookcaseWidth(), bcH = bookcaseHeight()
    const nbc = Math.max(1, visibleCases)
    const usedCols = Math.min(cols, nbc)
    const rows = Math.ceil(nbc / cols)
    const totalW = usedCols * bcW, totalH = rows * bcH
    const scale = Math.min(app.renderer.width / totalW, app.renderer.height / totalH) * 0.95
    world.scale.set(scale)
    world.position.set(
      (app.renderer.width - totalW * scale) / 2,
      (app.renderer.height - totalH * scale) / 2
    )
  }

  // --- interaction: wheel zoom (desktop), 1-finger drag/pan, 2-finger pinch,
  //     tap/click pick, hover (mouse only) ---
  function zoomAround(sx, sy, factor) {
    const wx = (sx - world.x) / world.scale.x
    const wy = (sy - world.y) / world.scale.y
    world.scale.set(world.scale.x * factor)
    world.position.set(sx - wx * world.scale.x, sy - wy * world.scale.y)
  }

  canvas.addEventListener('wheel', e => {
    e.preventDefault()
    zoomAround(e.offsetX, e.offsetY, e.deltaY < 0 ? 1.1 : 1 / 1.1)
  }, { passive: false })

  const pointers = new Map()      // active pointer id -> {x, y} in canvas coords
  let tapCandidate = false
  let lastX = 0, lastY = 0
  let pinch = null                // {dist, mx, my} of the two-finger gesture

  function pinchState() {
    const [a, b] = [...pointers.values()]
    return { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }
  }

  canvas.addEventListener('pointerdown', e => {
    pointers.set(e.pointerId, { x: e.offsetX, y: e.offsetY })
    try { canvas.setPointerCapture(e.pointerId) } catch { /* synthetic/already-released */ }
    if (onHover) onHover(null)
    if (pointers.size === 1) { tapCandidate = true; lastX = e.offsetX; lastY = e.offsetY }
    else { tapCandidate = false; pinch = pinchState() }
  })

  canvas.addEventListener('pointermove', e => {
    if (pointers.has(e.pointerId)) { const p = pointers.get(e.pointerId); p.x = e.offsetX; p.y = e.offsetY }

    if (pointers.size >= 2) {                      // pinch zoom + pan
      const cur = pinchState()
      if (pinch) {
        zoomAround(pinch.mx, pinch.my, cur.dist / pinch.dist)
        world.position.set(world.x + (cur.mx - pinch.mx), world.y + (cur.my - pinch.my))
      }
      pinch = cur
      return
    }
    if (pointers.size === 1) {                      // drag pan
      const dx = e.offsetX - lastX, dy = e.offsetY - lastY
      if (Math.abs(dx) + Math.abs(dy) > 3) tapCandidate = false
      world.position.set(world.x + dx, world.y + dy)
      lastX = e.offsetX; lastY = e.offsetY
      return
    }
    if (onHover) {                                  // mouse hover (no button down)
      const idx = hitTest((e.offsetX - world.x) / world.scale.x, (e.offsetY - world.y) / world.scale.y, cols, visibleCount)
      onHover(idx >= 0 ? collection.order()[idx] : null, e.clientX, e.clientY)
    }
  })

  canvas.addEventListener('pointerleave', () => { if (onHover) onHover(null) })

  function endPointer(e, allowTap) {
    const wasOne = pointers.size === 1
    pointers.delete(e.pointerId)
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId)
    if (pointers.size === 1) {                      // dropped 2 -> 1: rebase the drag
      const [p] = [...pointers.values()]; lastX = p.x; lastY = p.y; pinch = null
    } else if (pointers.size === 0) {
      pinch = null
      if (allowTap && wasOne && tapCandidate) {
        const idx = hitTest((e.offsetX - world.x) / world.scale.x, (e.offsetY - world.y) / world.scale.y, cols, visibleCount)
        if (idx >= 0) onPick(collection.order()[idx])
      }
    }
  }
  canvas.addEventListener('pointerup', e => endPointer(e, true))
  canvas.addEventListener('pointercancel', e => endPointer(e, false))

  const onResize = () => rebuild()
  window.addEventListener('resize', onResize)

  function destroy() {
    window.removeEventListener('resize', onResize)
    app.destroy(true)
  }

  return { rebuild, setVisibleCount, fitToView, focusBook, destroy }
}

// One bookcase drawn in local coords (origin at its top-left), shared by every
// instance via GraphicsContext so 100s of bookcases cost one geometry upload.
function buildCaseContext() {
  const ctx = new GraphicsContext()
  const bcW = bookcaseWidth(), bcH = bookcaseHeight(), boardH = SHELF_H - SPINE_H
  ctx.rect(0, 0, bcW, bcH).fill(BACK_PANEL)
  for (let s = 0; s < SHELVES_PER_BOOKCASE; s++) {
    const y = s * SHELF_H + SPINE_H
    ctx.rect(0, y, bcW, boardH).fill(BOARD)
    ctx.rect(0, y, bcW, boardH * 0.22).fill(BOARD_HI)
    ctx.rect(0, y + boardH * 0.8, bcW, boardH * 0.2).fill(BOARD_LO)
  }
  ctx.rect(0, 0, 0.5, bcH).fill(FRAME)
  ctx.rect(bcW - 0.5, 0, 0.5, bcH).fill(FRAME)
  return ctx
}

// A reusable book-spine texture in grayscale luminance: a rounded vertical
// highlight, a bright page-top cap, and faint title bands. Tinting it by a
// journal colour yields a shaded coloured spine, all sharing one texture.
function makeSpineTexture() {
  const w = 16, h = 64
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  const ctx = c.getContext('2d')
  const grad = ctx.createLinearGradient(0, 0, w, 0)
  grad.addColorStop(0, '#8c8c8c')
  grad.addColorStop(0.3, '#ffffff')
  grad.addColorStop(0.55, '#ececec')
  grad.addColorStop(1, '#9a9a9a')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.fillRect(0, 0, w, 3)
  ctx.fillStyle = 'rgba(0,0,0,0.20)'; ctx.fillRect(0, h - 2, w, 2)
  ctx.fillStyle = 'rgba(0,0,0,0.16)'
  ctx.fillRect(0, Math.round(h * 0.22), w, 4)
  ctx.fillRect(0, Math.round(h * 0.62), w, 3)
  return Texture.from(c)
}

// Deterministic [0,1) pseudo-random keyed by book id + salt.
function rnd(id, salt) {
  return ((Math.imul(id ^ salt, 2246822519) >>> 0) % 10000) / 10000
}

// Lighten/darken a colour by a per-id factor so same-journal neighbours vary.
function variedTint(base, id) {
  const f = 0.86 + rnd(id, 0x9e37) * 0.28
  const r = Math.min(255, ((base >> 16) & 255) * f) | 0
  const g = Math.min(255, ((base >> 8) & 255) * f) | 0
  const b = Math.min(255, (base & 255) * f) | 0
  return (r << 16) | (g << 8) | b
}
