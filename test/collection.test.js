import { describe, it, expect } from 'vitest'
import { createCollection } from '../src/model/collection.js'

// 6 books, pre-sorted by year as the build script guarantees.
const data = {
  year:    [2000, 2000, 2001, 2002, 2002, 2002],
  journal: [0,    1,    0,    1,    0,    1],
  cat:     [0,    1,    0,    1,    0,    1],
  sub:     [1,    2,    1,    3,    1,    2],
  cited:   [0,0,0,0,0,0],
  title:   ['Spatial lag model','Moran test','spatial weights','panel data','GWR study','quantile'],
  authors: ['Anselin L.','Getis A.','Anselin L.','LeSage J.','Fotheringham S.','Koenker R.'],
  doi:     ['','','','','','']
}

describe('collection', () => {
  it('no filter -> identity order', () => {
    const c = createCollection(data)
    expect(c.order()).toEqual([0,1,2,3,4,5])
  })
  it('category multi-filter keeps order contiguous (re-pack)', () => {
    const c = createCollection(data)
    c.setFilter({ cats: [1] })
    expect(c.order()).toEqual([1,3,5])
  })
  it('multiple categories match any of them', () => {
    const c = createCollection(data)
    c.setFilter({ cats: [0, 1] })
    expect(c.order()).toEqual([0,1,2,3,4,5]) // all
  })
  it('empty arrays mean "all"', () => {
    const c = createCollection(data)
    c.setFilter({ cats: [], subs: [] })
    expect(c.order()).toEqual([0,1,2,3,4,5])
  })
  it('combined journal+subs filter', () => {
    const c = createCollection(data)
    c.setFilter({ journal: 0, subs: [1] })
    expect(c.order()).toEqual([0,2,4])
  })
  it('search matches title or author, capped by limit', () => {
    const c = createCollection(data)
    const r = c.search('anselin')
    expect(r.map(x => x.id)).toEqual([0, 2])
    expect(r[0]).toMatchObject({ id: 0, year: 2000 })
    expect(c.search('a', 50)).toEqual([]) // < 2 chars
    expect(c.search('spatial', 1).length).toBe(1) // limit respected
  })
  it('indexOfId reflects the filtered order', () => {
    const c = createCollection(data)
    c.setFilter({ cats: [1] }) // order [1,3,5]
    expect(c.indexOfId(3)).toBe(1)
    expect(c.indexOfId(0)).toBe(-1)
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
    c.setFilter({ cats: [1] }) // ids [1,3,5] years [2000,2002,2002]
    expect(c.visibleCount(2000)).toBe(1)
    expect(c.visibleCount(2002)).toBe(3)
  })
})
