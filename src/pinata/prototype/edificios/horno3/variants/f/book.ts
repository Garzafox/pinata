// PROTOTYPE — Horno 3, variant F (pop-up book): the open book the pop-up rises from. A cloth-bound board, and on it
// the two page blocks meeting at the gutter, each page curving up from the gutter and flattening toward its outer edge
// as an open book's does, the stacked leaves showing on its sides. The pages carry a printed double border, a text
// block in the outer lower corner and a compass rose in the outer upper corner. It stays low (under ~1 m) so the
// gardener stands on it without sinking.
import { PRINT } from './print'
import { EDGE, type Ink, type Press, V, ink } from './press'

export interface Book {
  /** the page's height at x (world), for things glued on it */
  pageY: (x: number) => number
}

const COVER_TOP = 0.12

/**
 * An open book, its spine along z at x = sx, centred on z = zc: each page W wide (x) and H tall (z).
 */
export function book(p: Press, sx: number, zc: number, W: number, H: number, o: { cover?: string; paper?: string } = {}): Book {
  const y0 = COVER_TOP + 0.1
  const bulge = 0.65
  const pageY = (x: number) => {
    const d = Math.min(W, Math.abs(x - sx))
    return y0 + bulge * Math.sin(Math.min(1, d / (0.55 * W)) * (Math.PI / 2)) - 0.18 * Math.max(0, (d - 0.88 * W) / (0.12 * W)) ** 2
  }
  const cloth = ink(PRINT.CLOTH, o.cover ?? '#9c2f4a')
  const m = 2.2
  const z0 = zc - H / 2
  const z1 = zc + H / 2
  p.card(
    [[sx - W - m, -(z1 + m)], [sx + W + m, -(z1 + m)], [sx + W + m, -(z0 - m)], [sx - W - m, -(z0 - m)]],
    [],
    { o: V(0, COVER_TOP / 2, 0), u: V(1, 0, 0), v: V(0, 0, -1) },
    cloth,
    { thick: COVER_TOP, edge: cloth },
  )
  const paper = o.paper ?? '#f4ecd9'
  const leaves: Ink = ink(PRINT.LEAVES, '#efe5cf')
  // strips across each page, denser toward the gutter where the page curves
  const N = 14
  const ds = Array.from({ length: N + 1 }, (_, i) => W * (i / N) ** 1.6)
  for (const side of [1, -1]) {
    const page = ink(PRINT.PAGE, paper, W, H)
    const xs = ds.map((d) => sx + side * d)
    const uvOf = (x: number, z: number): [number, number] => [W - Math.abs(x - sx), z1 - z]
    for (let i = 0; i < N; i++) {
      const xa = xs[i]!
      const xb = xs[i + 1]!
      const ya = pageY(xa)
      const yb = pageY(xb)
      p.skin(V(xa, ya, z0), V(xb, yb, z0), V(xb, yb, z1), V(xa, ya, z1), V((xa + xb) / 2, -5, zc), uvOf(xa, z0), uvOf(xb, z0), uvOf(xb, z1), uvOf(xa, z1), page)
    }
    // the page block's ends and outer side: the leaves, stacked
    for (const z of [z0, z1]) {
      const pts = xs.map((x) => V(x, pageY(x), z))
      pts.push(V(xs[N]!, COVER_TOP, z), V(xs[0]!, COVER_TOP, z))
      p.poly(pts, leaves, { out: V(0, 0, z - zc), thick: 0.06, edge: EDGE, uvOf: (q) => [q.x, q.y] })
    }
    const xo = xs[N]!
    const yo = pageY(xo)
    p.poly([V(xo, COVER_TOP, z0), V(xo, COVER_TOP, z1), V(xo, yo, z1), V(xo, yo, z0)], leaves, { out: V(side, 0, 0), thick: 0.06, uvOf: (q) => [q.z, q.y] })
  }
  return { pageY }
}
