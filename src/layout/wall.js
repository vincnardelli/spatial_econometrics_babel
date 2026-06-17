// Pure bookshelf geometry in abstract "world units". No rendering here.
export const BOOKS_PER_SHELF = 20
export const SHELVES_PER_BOOKCASE = 5
export const BOOKS_PER_BOOKCASE = BOOKS_PER_SHELF * SHELVES_PER_BOOKCASE // 100

export const SPINE_W = 1
export const SPINE_H = 5
export const SPINE_GAP = 0.2
export const SHELF_H = 6      // SPINE_H + board
export const BC_PAD = 1       // left padding inside a bookcase

const SLOT = SPINE_W + SPINE_GAP

export function bookcaseWidth() { return BOOKS_PER_SHELF * SLOT + BC_PAD * 2 }
export function bookcaseHeight() { return SHELVES_PER_BOOKCASE * SHELF_H + BC_PAD }

// How many bookcases per row so the whole grid roughly matches the viewport aspect.
export function columnsFor(count, viewportAspect) {
  const nbc = Math.max(1, Math.ceil(count / BOOKS_PER_BOOKCASE))
  const cols = Math.round(Math.sqrt(nbc * viewportAspect * bookcaseHeight() / bookcaseWidth()))
  return Math.max(1, Math.min(cols, nbc))
}

// Layout-order index -> spine rect.
export function positionOf(index, cols) {
  const bc = Math.floor(index / BOOKS_PER_BOOKCASE)
  const within = index % BOOKS_PER_BOOKCASE
  const shelf = Math.floor(within / BOOKS_PER_SHELF)
  const pos = within % BOOKS_PER_SHELF
  const bcRow = Math.floor(bc / cols)
  const bcCol = bc % cols
  const x = bcCol * bookcaseWidth() + BC_PAD + pos * SLOT
  const y = bcRow * bookcaseHeight() + shelf * SHELF_H
  return { x, y, w: SPINE_W, h: SPINE_H }
}

// World point -> layout-order index, or -1 if it hits no spine / past `count`.
export function hitTest(wx, wy, cols, count) {
  const bcW = bookcaseWidth(), bcH = bookcaseHeight()
  const bcCol = Math.floor(wx / bcW)
  const bcRow = Math.floor(wy / bcH)
  if (bcCol < 0 || bcCol >= cols || bcRow < 0) return -1
  const lx = wx - bcCol * bcW - BC_PAD
  const pos = Math.floor(lx / SLOT)
  if (pos < 0 || pos >= BOOKS_PER_SHELF) return -1
  if (lx - pos * SLOT > SPINE_W) return -1
  const ly = wy - bcRow * bcH
  const shelf = Math.floor(ly / SHELF_H)
  if (shelf < 0 || shelf >= SHELVES_PER_BOOKCASE) return -1
  if (ly - shelf * SHELF_H > SPINE_H) return -1
  const bc = bcRow * cols + bcCol
  const index = bc * BOOKS_PER_BOOKCASE + shelf * BOOKS_PER_SHELF + pos
  if (index < 0 || index >= count) return -1
  return index
}
