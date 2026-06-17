import { describe, it, expect } from 'vitest'
import {
  BOOKS_PER_BOOKCASE, columnsFor, positionOf, hitTest, bookcaseWidth, bookcaseHeight
} from '../src/layout/wall.js'

describe('wall layout', () => {
  it('one bookcase holds 100 books', () => {
    expect(BOOKS_PER_BOOKCASE).toBe(100)
  })
  it('columnsFor is at least 1 and at most the bookcase count', () => {
    expect(columnsFor(50, 1.7)).toBe(1)        // <100 -> 1 bookcase -> 1 col
    expect(columnsFor(100000, 1.7)).toBeGreaterThan(1)
  })
  it('book 0 sits at top-left of bookcase 0', () => {
    const p = positionOf(0, 4)
    expect(p.x).toBeCloseTo(1)   // BC_PAD
    expect(p.y).toBeCloseTo(0)
  })
  it('book 20 starts the second shelf of bookcase 0', () => {
    const p = positionOf(20, 4)
    expect(p.x).toBeCloseTo(1)
    expect(p.y).toBeCloseTo(6)   // SHELF_H
  })
  it('book 100 starts bookcase 1 (next column)', () => {
    const p0 = positionOf(0, 4)
    const p100 = positionOf(100, 4)
    expect(p100.x).toBeGreaterThan(p0.x)
    expect(p100.y).toBeCloseTo(0)
  })
  it('hitTest is the inverse of positionOf (spine center)', () => {
    const cols = 4
    for (const idx of [0, 5, 19, 20, 99, 100, 257]) {
      const p = positionOf(idx, cols)
      const got = hitTest(p.x + p.w / 2, p.y + p.h / 2, cols, 1000)
      expect(got).toBe(idx)
    }
  })
  it('hitTest returns -1 past the book count', () => {
    const p = positionOf(500, 4)
    expect(hitTest(p.x + 0.5, p.y + 2.5, 4, 300)).toBe(-1)
  })
  it('hitTest returns -1 in the gap between two spines', () => {
    // book 0 spine spans x in [1,2); the gap is x in [2, 2.2)
    const p = positionOf(0, 4)
    expect(hitTest(p.x + 1.1, p.y + p.h / 2, 4, 1000)).toBe(-1) // 0.1 into the gap
  })
  it('hitTest returns -1 on the shelf board below a spine', () => {
    // spine height is 5; the board occupies y in [5,6) of the shelf row
    const p = positionOf(0, 4)
    expect(hitTest(p.x + p.w / 2, p.y + 5.5, 4, 1000)).toBe(-1)
  })
  it('hitTest returns -1 for negative coordinates', () => {
    expect(hitTest(-1, -1, 4, 1000)).toBe(-1)
    expect(hitTest(-1, 10, 4, 1000)).toBe(-1)
  })
})
