// PROTOTYPE — Nave Lewis inside: the east wing's end, a wedding (Cintermex rents the Nave for them), drawn round its
// parts (./blueprint.ts boda()): white pipe-and-drape closing it off from the exhibition, an arch of flowers at its
// opening, round tables in white with gold chairs and flowers, the dance floor, the couple's table before a flowered
// backdrop, the cake, papel picado from the trusses, a star piñata over the dance floor (it turns), the guests.
import type { Part, V3 } from '../../kit/parts'
import { picadoPrint, signPrint } from './art'
import * as B from './blueprint'
import { type Ctx, Q, TAU, add, ball, blk, cyl, mul, rng, strut } from './geo'
import { board } from './paint'

const { F, U_DIR, V_DIR, FACE } = B
const FLOWERS = ['#e86aa0', '#f4efe2', '#f0a630', '#d9479b', '#ffffff']

export function drawBoda(c: Ctx, p: Part, i: number): boolean {
  if (p.kind === 'wall' && p.id.startsWith('drape-')) return drape(c, p, i), true
  return false
}

/** a drape: white cloth in folds on a top rail, its uprights on base plates */
function drape(c: Ctx, p: Extract<Part, { kind: 'wall' }>, i: number) {
  const S = c.paper
  const a: V3 = [p.from[0], 0, p.from[1]]
  const b: V3 = [p.to[0], 0, p.to[1]]
  const L = Math.hypot(b[0] - a[0], b[2] - a[2])
  const d = mul([b[0] - a[0], 0, b[2] - a[2]], 1 / L)
  const n = Math.max(2, Math.round(L / 0.35))
  c.use(S, 'drape', i, 'white')
  for (let k = 0; k < n; k++) {
    const q0 = add(add(a, mul(d, (L * k) / n)), mul(U_DIR, k % 2 ? 0.05 : -0.05))
    const q1 = add(add(a, mul(d, (L * (k + 1)) / n)), mul(U_DIR, k % 2 ? -0.05 : 0.05))
    S.face([[q0[0], F, q0[2]], [q1[0], F, q1[2]], [q1[0], p.height - 0.05, q1[2]], [q0[0], p.height - 0.05, q0[2]]])
  }
  c.use(S, 'steel', i, 'steel')
  strut(S, [a[0], p.height, a[2]], [b[0], p.height, b[2]], 0.05, 0.05)
  const posts = Math.max(1, Math.round(L / 3))
  for (let k = 0; k <= posts; k++) {
    const q = add(a, mul(d, (L * k) / posts))
    strut(S, [q[0], F, q[2]], [q[0], p.height + 0.03, q[2]], 0.05, 0.05, U_DIR)
    blk(S, ...uvOf(q, 0.25), F, F + 0.03)
  }
}

/** a plan square round a world point, in the nave frame: [u0, v0, u1, v1] */
function uvOf(q: V3, h: number): [number, number, number, number] {
  const u = U_DIR[0] * q[0] + U_DIR[2] * q[2]
  const v = V_DIR[0] * q[0] + V_DIR[2] * q[2]
  return [u - h, v - h, u + h, v + h]
}

/** a gold chair at angle a round a table at (u, v), facing it */
function chair(c: Ctx, u: number, v: number, a: number, r: number, ix: number) {
  const S = c.paper
  const radial = add(mul(U_DIR, Math.cos(a)), mul(V_DIR, Math.sin(a)))
  const tangent = add(mul(U_DIR, -Math.sin(a)), mul(V_DIR, Math.cos(a)))
  const at = (rr: number, y: number) => add(Q(u, y, v), mul(radial, rr))
  c.use(S, 'gold', ix, 'accent')
  strut(S, at(r - 0.2, F + 0.45), at(r + 0.2, F + 0.45), 0.42, 0.05, tangent)
  strut(S, at(r + 0.2, F + 0.45), at(r + 0.2, F + 0.98), 0.4, 0.05, tangent)
  for (const s of [-1, 1]) strut(S, add(at(r, F), mul(tangent, s * 0.17)), add(at(r, F + 0.44), mul(tangent, s * 0.17)), 0.03, 0.03, tangent)
  c.use(S, 'tablecloth', ix, 'white')
  strut(S, at(r - 0.18, F + 0.48), at(r + 0.17, F + 0.48), 0.38, 0.04, tangent)
}

/** flowers: a little bunch of paper balls */
function flowers(c: Ctx, at: V3, ix: number, n = 5, r = 0.09) {
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU
    c.use(c.paper, board(FLOWERS[k % FLOWERS.length]!), ix, 'accent')
    ball(c.paper, add(at, add(mul(U_DIR, Math.cos(a) * r * 1.3), add(mul(V_DIR, Math.sin(a) * r * 1.3), [0, (k % 2) * r * 0.8, 0]))), r, 6, 4)
  }
}

export function decorBoda(c: Ctx) {
  const { pr, person } = c
  const S = c.paper
  const r = rng(131)
  // the arch of flowers over the drapes' opening
  {
    const [v0, v1] = B.DRAPE_OPEN
    const vc = (v0 + v1) / 2
    const R = (v1 - v0) / 2
    const ix = c.idx('drape-1')
    c.use(S, 'white', ix, 'white')
    for (const v of [v0, v1]) strut(S, Q(B.DRAPE_U, F, v), Q(B.DRAPE_U, F + 2.6, v), 0.1, 0.1, U_DIR)
    const pt = (t: number) => Q(B.DRAPE_U, F + 2.6 + Math.sin(t * Math.PI) * R * 0.8, v0 + (v1 - v0) * (1 - (Math.cos(t * Math.PI) + 1) / 2))
    for (let k = 0; k < 10; k++) {
      c.use(S, 'white', ix, 'white')
      strut(S, pt(k / 10), pt((k + 1) / 10), 0.1, 0.1)
      flowers(c, pt((k + 0.5) / 10), ix, 3, 0.13)
    }
    pr.face(signPrint(pr, 'sign:boda', [3.6, 0.6], '#f8f4ec', '#b5486e', 'BODA · ANA & LUIS'), Q(B.DRAPE_U - 0.08, F + 3.15, v0 - 2.6), FACE['u-'], [3.4, 0.56])
    void vc
  }
  // the tables: cloths to the floor, flowers in the middle, gold chairs round them, guests in some
  B.TABLES.forEach(([u, v], k) => {
    const ix = c.idx(`table-${k + 1}`)
    c.use(S, 'tablecloth', ix, 'white')
    cyl(S, Q(u, F + 0.2, v), Q(u, F + 0.74, v), B.TABLE_R + 0.06, 14, B.TABLE_R + 0.02, true)
    flowers(c, Q(u, F + 0.86, v), ix)
    c.use(S, board('#c9d4dc'), ix, 'glass')
    cyl(S, Q(u, F + 0.76, v), Q(u, F + 0.86, v), 0.06, 6)
    for (let j = 0; j < 8; j++) {
      const a = (j / 8) * TAU + k
      chair(c, u, v, a, 1.18, ix)
      if (r() < 0.6) person(u + Math.cos(a) * 1.13 * 1, F + 0.48, v + Math.sin(a) * 1.13, faceTo(Q(u + Math.cos(a) * 1.13, 0, v + Math.sin(a) * 1.13), Q(u, 0, v)), 'sit', r() < 0.1)
    }
  })
  // the couple's table and its backdrop, the cake
  {
    const [u0, v0, u1, v1] = B.HEAD_TABLE
    const ix = c.idx('head-table')
    for (let k = 0; k < 4; k++) flowers(c, Q((u0 + u1) / 2, F + 0.86, v0 + 0.8 + k * 1.8), ix, 6, 0.1)
    const [b0, w0, , w1] = B.BACKDROP
    for (let k = 0; k < 9; k++) flowers(c, Q(b0 - 0.12, F + 2.6 + Math.sin((k / 8) * Math.PI) * 0.3, w0 + 0.3 + ((w1 - w0 - 0.6) * k) / 8), c.idx('backdrop'), 4, 0.14)
    pr.face(signPrint(pr, 'sign:novios', [5.4, 1.1], '#f8f4ec', '#b5486e', '¡VIVAN LOS NOVIOS!', 'ANA & LUIS · NAVE LEWIS'), Q(b0, F + 1.7, (w0 + w1) / 2), FACE['u-'], [5.4, 1.1])
    // the couple, before their table: the bride's dress a white cone round her
    const vb = (v0 + v1) / 2 - 0.5
    c.use(S, 'tablecloth', ix, 'white')
    cyl(S, Q(u0 - 0.7, F, vb), Q(u0 - 0.7, F + 1.0, vb), 0.5, 12, 0.16)
    person(u0 - 0.7, F, vb, FACE['u-'])
    person(u0 - 0.7, F, vb + 0.75, FACE['u-'], 'stand', true)
    const [c0, d0, c1, d1] = B.CAKE
    const cu = (c0 + c1) / 2
    const cv = (d0 + d1) / 2
    c.use(S, 'tablecloth', c.idx('cake-table'), 'white')
    for (const [y0, y1, rr] of [[0.76, 1.0, 0.36], [1.0, 1.2, 0.27], [1.2, 1.38, 0.18]] as const) cyl(S, Q(cu, F + y0, cv), Q(cu, F + y1, cv), rr, 12)
    flowers(c, Q(cu, F + 1.42, cv), c.idx('cake-table'), 4, 0.06)
  }
  // the dancers
  {
    const [u0, v0, u1, v1] = B.DANCE
    for (let k = 0; k < 18; k++) person(u0 + 0.6 + r() * (u1 - u0 - 1.2), F + 0.06, v0 + 0.6 + r() * (v1 - v0 - 3.2), r() * TAU, r() < 0.15 ? 'kid' : 'stand', r() < 0.5)
  }
  // the star piñata over the dance floor's north edge, the kids under it, one with the stick
  {
    const { u, v, y } = B.PINATA
    const ix = c.idx('dance-floor')
    const cen = Q(u, y - 0.55, v)
    c.use(c.roof, 'rope', ix, 'white')
    strut(c.roof, Q(u, y, v), Q(u, B.TIE - 0.11, v), 0.03, 0.03, U_DIR)
    const P = c.pin
    c.use(P, board('#d9479b'), ix, 'accent')
    ball(P, cen, 0.55, 10, 7)
    const tips = ['#f2d23c', '#2f8fce', '#3fae72', '#f0a630', '#e2423b', '#7b4fc4']
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU
      const d = add(mul(U_DIR, Math.cos(a)), mul(V_DIR, Math.sin(a)))
      c.use(P, board(tips[k]!), ix, 'accent')
      cyl(P, add(cen, mul(d, 0.42)), add(cen, mul(d, 1.3)), 0.24, 8, 0.03)
      c.use(P, board(tips[(k + 2) % 6]!), ix, 'accent')
      cyl(P, add(cen, mul(d, 1.28)), add(add(cen, mul(d, 1.3)), [0, -0.45, 0]), 0.06, 5, 0.12)
    }
    c.use(P, board('#f2d23c'), ix, 'accent')
    cyl(P, add(cen, [0, -0.42, 0]), add(cen, [0, -1.25, 0]), 0.24, 8, 0.03)
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU + 0.4
      const at = Q(u + Math.cos(a) * 2.2, F + 0.06, v - 1.0 + Math.sin(a) * 1.6)
      person(u + Math.cos(a) * 2.2, F + 0.06, v - 1.0 + Math.sin(a) * 1.6, faceTo(at, cen), 'kid', k === 1 || k === 4)
    }
    c.use(S, 'wood', ix, 'accent')
    const a = 0.4 + TAU / 6
    strut(S, Q(u + Math.cos(a) * 2.2, F + 1.06, v - 1.0 + Math.sin(a) * 1.6), Q(u + Math.cos(a) * 1.3, F + 1.95, v - 1.0 + Math.sin(a) * 0.9), 0.05, 0.05)
  }
  // waiters, guests standing at the edges
  for (const [u, v] of [[96.5, -2.0], [100.2, 7.4], [91.2, -9.8], [107.4, 4.8], [112.5, -9.0]] as const) person(u, F, v, r() * TAU, 'stand', false)
  // papel picado from tie to tie over the wedding
  const cols = ['#e2423b', '#f2d23c', '#2f8fce', '#3fae72', '#d9479b', '#f0a630', '#7b4fc4']
  const keys = cols.map((cl) => picadoPrint(pr, cl))
  const us = B.TRUSS_U.filter((u) => u > B.DRAPE_U && u < B.IU1)
  let f = 0
  for (let k = 0; k + 1 < us.length; k++)
    for (const v of [-12.5, -6.5, -0.5]) {
      const [u0, u1] = [us[k]!, us[k + 1]!]
      const at = (t: number) => Q(u0 + (u1 - u0) * t, B.TIE - 0.11 - 1.3 * 4 * t * (1 - t), v)
      c.use(c.roof, 'rope', c.idx('dance-floor'), 'accent')
      for (let s = 0; s < 6; s++) strut(c.roof, at(s / 6), at((s + 1) / 6), 0.025, 0.025)
      for (let j = 1; j < 12; j++) {
        const q = at(j / 12)
        pr.hang(keys[f % keys.length]!, [q[0], q[1] - 0.3, q[2]], FACE['v+'], [0.42, 0.56], keys[f++ % keys.length]!, 'roof')
      }
    }
}

/** the yaw (0 faces +z) from a point toward another */
const faceTo = (from: V3, to: V3) => Math.atan2(to[0] - from[0], to[2] - from[2])
