import { Application, Container, Sprite, Texture } from 'pixi.js'
import { positionOf, columnsFor, hitTest, bookcaseWidth, bookcaseHeight } from '../layout/wall.js'
import { journalColor } from './color.js'

// Renders the current filtered order as tinted spines in one WebGL container.
// rebuild() runs on filter/resize (recomputes all positions+colors).
// setVisibleCount() runs every timeline frame (only toggles the changed tail).
export async function createWall(canvas, collection, onPick) {
  const app = new Application()
  await app.init({ canvas, resizeTo: canvas.parentElement, background: '#1a140d', antialias: true })

  const world = new Container()
  app.stage.addChild(world)

  const white = Texture.WHITE
  const sprites = []
  let cols = 1
  let visibleCount = 0

  function aspect() { return app.renderer.width / app.renderer.height }

  function rebuild() {
    const order = collection.order()
    cols = columnsFor(order.length, aspect())
    // grow the sprite pool to fit
    while (sprites.length < order.length) {
      const s = new Sprite(white)
      world.addChild(s)
      sprites.push(s)
    }
    for (let i = 0; i < sprites.length; i++) {
      const s = sprites[i]
      if (i < order.length) {
        const p = positionOf(i, cols)
        s.position.set(p.x, p.y)
        s.width = p.w; s.height = p.h
        s.tint = journalColor(collection.data.journal[order[i]])
        s.visible = i < visibleCount
      } else {
        s.visible = false
      }
    }
    fitToView()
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
