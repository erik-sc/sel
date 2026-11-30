/**
 * A note's icon: a GitHub-style identicon drawn from the note's id, never chosen by hand. A
 * 5×5 grid mirrored on its vertical axis, in a pastel hue, on a 20% tint of the same hue.
 * Ported from the approved POC (`hsh` and `ico` in
 * docs/superpowers/specs/assets/2026-11-30-sel-notepad-poc.html): the same id draws the same icon
 * there and here. Pure: free of React, the DOM and the store.
 */

/** 32-bit FNV-1a of the text, over the first UTF-16 unit of each character (as the POC does). */
export function fnv1a(text: string): number {
  let hash = 2166136261
  for (const char of text) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619)
  return hash >>> 0
}

export interface Identicon {
  /** 0–359, from the hash of the id. */
  hue: number
  /** The squares' colour. */
  color: string
  /** The tile behind them: the colour at 20% over the sheet. */
  background: string
  /** cells[y][x], true where a square is drawn; columns 0/4 and 1/3 are equal. */
  cells: boolean[][]
  /** The squares as an SVG document (viewBox 0 0 5 5, filled with `color`). */
  svg: string
}

const cache = new Map<string, Identicon>()
/** Ids drawn at once in a long sidebar stay cached; past this the cache starts over. */
const CACHE_LIMIT = 2000

export function identicon(id: string): Identicon {
  const hit = cache.get(id)
  if (hit) return hit
  const hue = fnv1a(id) % 360
  const bits = fnv1a(`${id}·`)
  const color = `hsl(${hue} 30% 58%)`
  const cells = Array.from({ length: 5 }, () => [false, false, false, false, false])
  let rects = ''
  for (let x = 0; x < 3; x++) {
    for (let y = 0; y < 5; y++) {
      if (((bits >> (x * 5 + y)) & 1) === 0) continue
      cells[y][x] = true
      rects += `<rect x="${x}" y="${y}" width="1" height="1"/>`
      if (x < 2) {
        cells[y][4 - x] = true
        rects += `<rect x="${4 - x}" y="${y}" width="1" height="1"/>`
      }
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 5 5" fill="${color}" shape-rendering="crispEdges">${rects}</svg>`
  const icon: Identicon = { hue, color, background: `color-mix(in srgb, ${color} 20%, var(--sheet))`, cells, svg }
  if (cache.size >= CACHE_LIMIT) cache.clear()
  cache.set(id, icon)
  return icon
}
