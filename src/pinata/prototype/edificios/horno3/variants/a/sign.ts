// PROTOTYPE — Horno 3, variant A: a sign board whose lettering is painted into the paper's region grid (a tiny pixel
// font), so the words are laid in mosaic tiles like the rest. Any landmark's name board can reuse it.
import type { V3 } from '../../../../paper/sdf'
import { Kit, add, cross, dot, mul, sub } from './kit'
import { paint, paper } from './shapes'

/** 5×7 lowercase glyphs (and a small raised 3), rows top to bottom */
const GLYPHS: Record<string, string[]> = {
  h: ['10000', '10000', '10110', '11001', '10001', '10001', '10001'],
  o: ['00000', '00000', '01110', '10001', '10001', '10001', '01110'],
  r: ['00000', '00000', '10110', '11001', '10000', '10000', '10000'],
  n: ['00000', '00000', '10110', '11001', '10001', '10001', '10001'],
  '³': ['1110', '0001', '0110', '0001', '1110', '0000', '0000'],
}

/** is (col, row) of the text inked? columns run left to right, one blank column between glyphs */
function textPixels(text: string) {
  const cols: boolean[][] = []
  for (const ch of text) {
    const g = GLYPHS[ch]!
    for (let c = 0; c < g[0]!.length; c++) cols.push(g.map((row) => row[c] === '1'))
    cols.push(g.map(() => false))
  }
  cols.pop()
  return cols
}

export interface SignSpec {
  text: string
  /** the board's centre, the reading direction (horizontal) and its size: length, height, thickness */
  c: V3
  along: V3
  size: [number, number, number]
  /** the pixel's size, metres */
  px: number
  colors: { board: string; ink: string; edge: string }
}

/** the board as a mesh of its own, lettered in tiles */
export function sign(s: SignSpec) {
  const kit = new Kit()
  const [L, H, T] = s.size
  const half = mul(s.along, L / 2)
  kit.bar(sub(s.c, half), add(s.c, half), T, H)
  const out = cross(s.along, [0, 1, 0])
  const cols = textPixels(s.text)
  const w = cols.length * s.px
  const h = 7 * s.px
  const vox = s.px / 3
  const r = Math.hypot(L, T) / 2 + 0.5
  const min: V3 = [s.c[0] - r, s.c[1] - H / 2 - 0.5, s.c[2] - r]
  const max: V3 = [s.c[0] + r, s.c[1] + H / 2 + 0.5, s.c[2] + r]
  const REG = ['board', 'ink', 'edge'] as const
  const tiles = paint(min, max, vox, REG, (p) => {
    const d = sub(p, s.c)
    const u = dot(d, s.along)
    const v = d[1]
    if (Math.abs(u) > L / 2 - s.px * 0.9 || Math.abs(v) > H / 2 - s.px * 0.9) return 'edge'
    // the lettering is on the front (and mirrored-free on the back, read from behind)
    const side = dot(d, out) >= 0 ? 1 : -1
    const col = Math.floor(((side > 0 ? u : -u) + w / 2) / s.px)
    const row = Math.floor((h / 2 - v) / s.px)
    if (col >= 0 && col < cols.length && row >= 0 && row < 7 && cols[col]![row]) return 'ink'
    return 'board'
  })
  const geometry = kit.geometry()
  return { geometry, material: paper(tiles, s.colors, REG, s.px * 0.55, s.px * 0.42, vox), triangles: kit.triangles }
}
