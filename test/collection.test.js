import { describe, it, expect } from 'vitest'
import { createCollection } from '../src/model/collection.js'

// 6 books, pre-sorted by year as the build script guarantees.
const data = {
  year:    [2000, 2000, 2001, 2002, 2002, 2002],
  journal: [0,    1,    0,    1,    0,    1],
  cat:     [0,    1,    0,    1,    0,    1],
  sub:     [1,    2,    1,    3,    1,    2],
  cited:   [0,0,0,0,0,0],
  title:   ['a','b','c','d','e','f'],
  authors: ['','','','','',''],
  doi:     ['','','','','','']
}

describe('collection', () => {
  it('no filter -> identity order', () => {
    const c = createCollection(data)
    expect(c.order()).toEqual([0,1,2,3,4,5])
  })
  it('category filter keeps order contiguous (re-pack)', () => {
    const c = createCollection(data)
    c.setFilter({ cat: 1 })
    expect(c.order()).toEqual([1,3,5])
  })
  it('combined journal+sub filter', () => {
    const c = createCollection(data)
    c.setFilter({ journal: 0, sub: 1 })
    expect(c.order()).toEqual([0,2,4])
  })
  it('visibleCount below first year is 0', () => {
    const c = createCollection(data)
    expect(c.visibleCount(1999)).toBe(0)
  })
  it('visibleCount at maxYear reveals everything', () => {
    const c = createCollection(data)
    expect(c.visibleCount(2002)).toBe(6)
  })
  it('visibleCount at an intermediate year is inclusive', () => {
    const c = createCollection(data)
    expect(c.visibleCount(2000)).toBe(2) // both year-2000 books
    expect(c.visibleCount(2001)).toBe(3)
  })
  it('fractional threshold reveals part of the next year', () => {
    const c = createCollection(data)
    // through 2001 = 3 visible; +50% of the three 2002 books = 3 + 2 (rounded)
    expect(c.visibleCount(2001.5)).toBe(5)
  })
  it('visibleCount respects the active filter', () => {
    const c = createCollection(data)
    c.setFilter({ cat: 1 }) // ids [1,3,5] years [2000,2002,2002]
    expect(c.visibleCount(2000)).toBe(1)
    expect(c.visibleCount(2002)).toBe(3)
  })
})
