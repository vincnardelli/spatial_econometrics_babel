import { Application, Container, Graphics, Sprite, Texture } from 'pixi.js'
import {
  positionOf, columnsFor, hitTest, bookcaseWidth, bookcaseHeight,
  SPINE_W, SPINE_H, SHELF_H, SHELVES_PER_BOOKCASE
} from '../layout/wall.js'
import { journalColor } from './color.js'

// SEA brand tones for the wooden/navy bookcase structure.
const BG = '#0b1430'
const BACK_PANEL = 0x16285a
const BOARD = 0x274884
const BOARD_HI = 0x4a6fb0   // lit top edge of a shelf board
const BOARD_LO = 0x0d1c44   // shadow under a shelf board
const FRAME = 0x1d3263      // bookcase uprights

// Renders the current filtered order as realistic, tinted book spines standing
// on SEA-styled shelves. rebuild() runs on filter/resize; setVisibleCount()
// runs every timeline frame and only toggles the changed tail.
export async function createWall(canvas, collection, onPick) {
  const app = new Application()
  await app.init({ canvas, resizeTo: canvas.parentElement, background: BG, antialias: true })

  const world = new Container()
  app.stage.addChild(world)

  const shelves = new Graphics()       // drawn behind the books
  world.addChild(shelves)

  const spineTex = makeSpineTexture()
  const sprites = []
  let cols = 1
  let visibleCount = 0

  function aspect() { return app.renderer.width / app.renderer.height }

  function rebuild() {
    const order = collection.order()
    cols = columnsFor(order.length, aspect())
    drawShelves(order.length, cols)
    while (sprites.length < order.length) {
      const s = new Sprite(spineTex)
      world.addChild(s)
      sprites.push(s)
    }
    for (let i = 0; i < sprites.length; i++) {
      const s = sprites[i]
      if (i < order.length) {
        const p = positionOf(i, cols)
        const id = order[i]
        // per-book variation so neighbours differ: slim/wide, tall/short, lighter/darker.
        const wf = 0.74 + rnd(id, 0x1111) * 0.26
        const hf = 0.82 + rnd(id, 0x2222) * 0.18
        const w = SPINE_W * wf, h = SPINE_H * hf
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

  function drawShelves(count, cols) {
    shelves.clear()
    const nbc = Math.max(1, Math.ceil(count / 100))
    const bcW = bookcaseWidth(), bcH = bookcaseHeight()
    const boardH = SHELF_H - SPINE_H
    for (let b = 0; b < nbc; b++) {
      const bx = (b % cols) * bcW
      const by = Math.floor(b / cols) * bcH
      shelves.rect(bx, by, bcW, bcH).fill(BACK_PANEL)
      for (let s = 0; s < SHELVES_PER_BOOKCASE; s++) {
        const y = by + s * SHELF_H + SPINE_H
        shelves.rect(bx, y, bcW, boardH).fill(BOARD)
        shelves.rect(bx, y, bcW, boardH * 0.22).fill(BOARD_HI)              // lit top edge
        shelves.rect(bx, y + boardH * 0.8, bcW, boardH * 0.2).fill(BOARD_LO) // shadow underneath
      }
      shelves.rect(bx, by, 0.5, bcH).fill(FRAME)                 // left upright
      shelves.rect(bx + bcW - 0.5, by, 0.5, bcH).fill(FRAME)     // right upright
    }
  }

  function setVisibleCount(n) {
    const order = collection.order()
    n = Math.max(0, Math.min(n, order.length))
    const lo = Math.min(visibleCount, n)
    const hi = Math.max(visibleCount, n)
    for (let i = lo; i < hi; i++) sprites[i].visible = i < n
    visibleCount = n
  }

  function fitToView() {
    const order = collection.order()
    const nbc = Math.max(1, Math.ceil(order.length / 100))
    const rows = Math.ceil(nbc / cols)
    const totalW = cols * bookcaseWidth()
    const totalH = rows * bookcaseHeight()
    const scale = Math.min(app.renderer.width / totalW, app.renderer.height / totalH) * 0.95
    world.scale.set(scale)
    world.position.set(
      (app.renderer.width - totalW * scale) / 2,
      (app.renderer.height - totalH * scale) / 2
    )
  }

  // --- interaction: wheel zoom around pointer, drag pan, click pick ---
  let dragging = false, moved = false, lastX = 0, lastY = 0
  canvas.addEventListener('wheel', e => {
    e.preventDefault()
    const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1
    const wx = (e.offsetX - world.x) / world.scale.x
    const wy = (e.offsetY - world.y) / world.scale.y
    world.scale.set(world.scale.x * factor)
    world.position.set(e.offsetX - wx * world.scale.x, e.offsetY - wy * world.scale.y)
  }, { passive: false })

  canvas.addEventListener('pointerdown', e => {
    dragging = true; moved = false; lastX = e.offsetX; lastY = e.offsetY
    canvas.setPointerCapture(e.pointerId)
  })
  canvas.addEventListener('pointermove', e => {
    if (!dragging) return
    const dx = e.offsetX - lastX, dy = e.offsetY - lastY
    if (Math.abs(dx) + Math.abs(dy) > 3) moved = true
    world.position.set(world.x + dx, world.y + dy)
    lastX = e.offsetX; lastY = e.offsetY
  })
  canvas.addEventListener('pointerup', e => {
    dragging = false
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId)
    if (moved) return
    const wx = (e.offsetX - world.x) / world.scale.x
    const wy = (e.offsetY - world.y) / world.scale.y
    const idx = hitTest(wx, wy, cols, visibleCount)
    if (idx >= 0) onPick(collection.order()[idx])
  })

  const onResize = () => rebuild()
  window.addEventListener('resize', onResize)

  function destroy() {
    window.removeEventListener('resize', onResize)
    app.destroy(true)
  }

  return { rebuild, setVisibleCount, fitToView, destroy }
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
  ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.fillRect(0, 0, w, 3)        // page-top cap
  ctx.fillStyle = 'rgba(0,0,0,0.20)'; ctx.fillRect(0, h - 2, w, 2)          // base shadow
  ctx.fillStyle = 'rgba(0,0,0,0.16)'
  ctx.fillRect(0, Math.round(h * 0.22), w, 4)                              // title band
  ctx.fillRect(0, Math.round(h * 0.62), w, 3)                              // author band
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
