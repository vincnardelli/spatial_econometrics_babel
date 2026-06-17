import { describe, it, expect } from 'vitest'
import { hueFor, journalColor } from '../src/render/color.js'

describe('color', () => {
  it('hue is stable and in [0,360)', () => {
    expect(hueFor(42)).toBe(hueFor(42))
    expect(hueFor(42)).toBeGreaterThanOrEqual(0)
    expect(hueFor(42)).toBeLessThan(360)
  })
  it('journalColor is a 24-bit int and stable per id', () => {
    const c = journalColor(7)
    expect(c).toBe(journalColor(7))
    expect(c).toBeGreaterThanOrEqual(0)
    expect(c).toBeLessThanOrEqual(0xffffff)
  })
  it('different ids usually differ', () => {
    expect(journalColor(1)).not.toBe(journalColor(2))
  })
})
