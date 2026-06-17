// Deterministic hue per journal id, rendered to a 24-bit RGB int for PixiJS tint.
export function hueFor(id) {
  return (Math.imul(id, 2654435761) >>> 0) % 360
}

export function journalColor(id) {
  return hslToHex(hueFor(id), 70, 55)
}

function hslToHex(h, s, l) {
  s /= 100; l /= 100
  const k = n => (n + h / 30) % 12
  const a = s * Math.min(l, 1 - l)
  const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  const r = Math.round(f(0) * 255)
  const g = Math.round(f(8) * 255)
  const b = Math.round(f(4) * 255)
  return (r << 16) | (g << 8) | b
}
