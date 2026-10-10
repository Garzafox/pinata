// PROTOTYPE — Nave Lewis inside: the east wing's Mesoamerica (the Mexican half of 2007's "Isis y la Serpiente
// Emplumada"), drawn round its parts (./blueprint.ts meso()): the portal with its stepped-fret frieze and serpent heads,
// two Olmec colossal heads, a Maya stela and its altar, a model of a stepped temple with its stair and shrine, the Aztec
// Sun Stone, a Chac Mool, codex screens, vitrines of jade, clay and figurines, banners, an archaeologist and visitors.
import * as THREE from 'three'
import type { Part } from '../../kit/parts'
import { bannerPrint, codexPrint, grecaPrint, signPrint, stelaPrint, sunStonePrint, titlePrint } from './art'
import * as B from './blueprint'
import { centreOf } from './egipto'
import { type Ctx, Q, TAU, ball, blk, cyl, frustum, rng, strut } from './geo'
import { board } from './paint'

const { F, V_DIR, FACE } = B

export function drawMeso(c: Ctx, p: Part, i: number): boolean {
  if (/^olmec-\d$/.test(p.id)) return olmec(c, p, i), true
  if (p.id === 'chacmool') return chacmool(c, i), true
  return false
}

/** an Olmec colossal head: its basalt dome (the part's lathe, drawn by the caller), the helmet's cap and band, the ear
 *  flaps, the broad nose, the full lips, the heavy-lidded eyes, facing the way in (−u) */
function olmec(c: Ctx, p: Part, i: number) {
  if (p.kind !== 'vessel') return
  const [x, , z] = p.at
  const u = B.U_DIR[0] * x + B.U_DIR[2] * z
  const v = V_DIR[0] * x + V_DIR[2] * z
  const b = F + 0.3
  const S = c.paper
  c.use(S, 'basalt', i, 'steel')
  // the head: the part's lathe
  const g = new THREE.LatheGeometry(p.profile.map(([r, y]) => new THREE.Vector2(Math.max(r, 0.001), y)), 14)
  g.translate(...Q(u, b, v))
  S.geometry(g)
  c.use(S, 'stone', i, 'concrete')
  ball(S, Q(u + 0.08, b + 2.15, v), 1.02, 12, 6, 0.6)
  cyl(S, Q(u, b + 1.95, v), Q(u, b + 2.2, v), 1.11, 14)
  for (const s of [-1, 1]) blk(S, u - 0.3, v + s * 1.08 - 0.18, u + 0.3, v + s * 1.08 + 0.18, b + 0.7, b + 1.95)
  const f = u - 1.1
  c.use(S, 'basalt', i, 'steel')
  frustum(S, [f - 0.22, v - 0.24, f + 0.1, v + 0.24], b + 1.05, b + 1.5, [0.18, 0], [0.12, 0.12])
  ball(S, Q(f - 0.04, b + 0.82, v), 0.3, 8, 4, 0.32)
  ball(S, Q(f - 0.02, b + 0.66, v), 0.27, 8, 4, 0.3)
  c.use(S, 'black', i, 'steel')
  for (const s of [-1, 1]) ball(S, Q(f + 0.05, b + 1.62, v + s * 0.32), 0.15, 8, 4, 0.4)
  c.use(S, 'stone', i, 'concrete')
  for (const s of [-1, 1]) blk(S, f - 0.06, v + s * 0.32 - 0.22, f + 0.04, v + s * 0.32 + 0.22, b + 1.74, b + 1.84)
}

/** the Chac Mool: reclining, knees up, propped on its elbows, its head turned to the way in, a bowl on its belly */
function chacmool(c: Ctx, i: number) {
  const [u0, v0, u1, v1] = B.CHACMOOL
  const v = (v0 + v1) / 2
  const b = F + 0.5
  const S = c.paper
  c.use(S, 'stone', i, 'concrete')
  blk(S, u0 + 1.0, v - 0.32, u0 + 1.65, v + 0.32, b, b + 0.35)
  for (const s of [-1, 1]) {
    strut(S, Q(u0 + 1.55, b + 0.25, v + s * 0.18), Q(u0 + 2.05, b + 0.72, v + s * 0.18), 0.2, 0.2)
    strut(S, Q(u0 + 2.05, b + 0.72, v + s * 0.18), Q(u0 + 2.4, b + 0.08, v + s * 0.18), 0.17, 0.17)
    strut(S, Q(u0 + 0.75, b + 0.55, v + s * 0.36), Q(u0 + 0.85, b + 0.08, v + s * 0.36), 0.12, 0.12)
  }
  strut(S, Q(u0 + 1.2, b + 0.25, v), Q(u0 + 0.6, b + 0.7, v), 0.5, 0.36)
  blk(S, u0 + 0.12, v - 0.18, u0 + 0.5, v + 0.18, b + 0.65, b + 1.0)
  c.use(S, 'templeRed', i, 'accent')
  cyl(S, Q(u0 + 1.05, b + 0.52, v), Q(u0 + 1.05, b + 0.66, v), 0.2, 10, 0.24)
}

export function decorMeso(c: Ctx) {
  const { pr, person } = c
  const S = c.paper
  const wing = c.idx('floor-e')
  // the portal: the stepped-fret frieze on its face, the feathered serpents' heads at its feet, the title
  {
    const [a, b] = B.PORTAL
    const u = a![0]
    const v0 = a![1]
    const v1 = b![3]
    pr.face(grecaPrint(pr, [8.6, 1.1]), Q(u, F + B.PORTAL_H + 0.65, (v0 + v1) / 2), FACE['u-'], [8.6, 1.1])
    for (const [p, k] of [[a!, 0], [b!, 1]] as const) {
      pr.face(grecaPrint(pr, [1.0, 5.6]), Q(p[0], F + 3.0, (p[1] + p[3]) / 2), FACE['u-'], [1.0, 5.6])
      const vc = (p[1] + p[3]) / 2
      c.use(S, 'templeRed', c.idx(`portal-${k + 1}`), 'accent')
      blk(S, p[0] - 0.9, vc - 0.45, p[0], vc + 0.45, F, F + 0.7)
      c.use(S, 'stone', c.idx(`portal-${k + 1}`), 'concrete')
      blk(S, p[0] - 1.05, vc - 0.38, p[0] - 0.85, vc + 0.38, F + 0.05, F + 0.25)
      c.use(S, 'black', c.idx(`portal-${k + 1}`), 'steel')
      for (const s of [-1, 1]) ball(S, Q(p[0] - 0.75, F + 0.55, vc + s * 0.25), 0.08, 6, 4)
      c.use(S, board('#2a9d8f'), c.idx(`portal-${k + 1}`), 'accent')
      for (let j = 0; j < 5; j++) strut(S, Q(p[0] - 0.1, F + 0.7, vc - 0.4 + j * 0.2), Q(p[0] - 0.05, F + 1.15, vc - 0.45 + j * 0.22), 0.06, 0.06)
    }
    pr.face(titlePrint(pr, 'title:meso', [5.6, 1.5], '#a8322a', '#efe4cc', 'MESOAMÉRICA', 'ISIS Y LA SERPIENTE EMPLUMADA · EL MÉXICO ANTIGUO'), Q(B.XE - 0.15, 5.3, -3), FACE['u-'], [5.6, 1.5])
  }
  // the Olmec heads' labels and visitors
  B.OLMECS.forEach(([u, v], k) => {
    pr.face(signPrint(pr, `sign:olmec-${k}`, [1.8, 0.24], '#2a221d', '#efe4cc', k ? 'CABEZA COLOSAL 1 · SAN LORENZO' : 'CABEZA COLOSAL · LA VENTA'), Q(u - 1.4, F + 0.15, v), FACE['u-'], [1.7, 0.2])
    person(u - 2.4, F, v + 0.8, FACE['u+'])
    person(u - 2.2, F, v - 0.9, FACE['u+'], k ? 'kid' : 'stand', !k)
  })
  // the stela's two faces, its altar's band
  {
    const { u, v } = B.STELA
    const y = F + 0.25 + 2.1
    pr.face(stelaPrint(pr, 0), Q(u - 0.3, y, v), FACE['u-'], [1.8, 4.0])
    pr.face(stelaPrint(pr, 1), Q(u + 0.3, y, v), FACE['u+'], [1.8, 4.0])
    pr.face(signPrint(pr, 'sign:stela', [1.6, 0.26], '#2a221d', '#efe4cc', 'ESTELA MAYA · COPÁN'), Q(u - 0.6, F + 0.13, v), FACE['u-'], [1.2, 0.2])
    person(u - 4.2, F, v + 1.0, FACE['u+'])
    person(u - 4.0, F, v - 1.3, FACE['u+'], 'kid')
  }
  // the temple model: a stair up its west face (a block before each tier, three steps in it), serpent heads at its
  // foot, a roof comb on the shrine, its doorway
  {
    const { u, v } = B.TEMPLE
    let y = F
    B.TEMPLE_TIERS.forEach((h, k) => {
      const front = u - (B.TEMPLE.w / 2 - k * 0.9)
      c.use(S, 'templeRed', c.idx(`temple-${k + 1}`), 'accent')
      for (let j = 0; j < 3; j++) blk(S, front - 0.45 + j * 0.15, v - 1.0, front, v + 1.0, y, y + ((j + 1) * h) / 3)
      c.use(S, 'stone', c.idx(`temple-${k + 1}`), 'concrete')
      for (const s of [-1, 1]) blk(S, front - 0.5, v + s * 1.1 - 0.12, front, v + s * 1.1 + 0.12, y, y + h + 0.05)
      y += h
    })
    c.use(S, 'templeRed', c.idx('temple-1'), 'accent')
    for (const s of [-1, 1]) ball(S, Q(u - B.TEMPLE.w / 2 - 0.55, F + 0.3, v + s * 1.1), 0.3, 8, 5)
    c.use(S, 'stone', c.idx('temple-shrine'), 'concrete')
    blk(S, u - 0.3, v - 1.2, u + 0.3, v + 1.2, y + 1.0, y + 1.6)
    pr.def('doorway', [0.7, 0.8], (g, W, H) => {
      g.fillStyle = '#2a221d'
      g.fillRect(0, 0, W, H)
    }, '#2a221d')
    pr.face('doorway', Q(u - 1.0, y + 0.42, v), FACE['u-'], [0.7, 0.8])
    pr.face(grecaPrint(pr, [2.4, 0.3]), Q(u - 1.0, y + 0.85, v), FACE['u-'], [2.4, 0.26])
    pr.face(signPrint(pr, 'sign:temple', [2.6, 0.3], '#2a221d', '#efe4cc', 'MAQUETA · TEMPLO DE KUKULCÁN'), Q(u - B.TEMPLE.w / 2, F + 0.5, v - 3.0), FACE['u-'], [2.4, 0.28])
    for (const [du, dv, f, pose] of [[-6.6, -4, 'u+', 'stand'], [-6.4, 2.6, 'u+', 'kid'], [0, -6.5, 'v+', 'stand'], [2.5, 2.8 + 0.6, 'v-', 'stand'], [-6.8, -1.2, 'u+', 'stand']] as const)
      person(u + du, F, v + dv + (dv > 2 ? 0.5 : 0), FACE[f], pose)
  }
  // the Sun Stone's two faces, its label, the archaeologist by it
  {
    const { u, v, r, t, y } = B.SUN
    const key = sunStonePrint(pr)
    pr.face(key, Q(u - t / 2, y + r, v), FACE['u-'], [3.6, 3.6])
    pr.face(key, Q(u + t / 2, y + r, v), FACE['u+'], [3.6, 3.6])
    pr.face(signPrint(pr, 'sign:sun', [2.2, 0.26], '#2a221d', '#efe4cc', 'PIEDRA DEL SOL · MEXICA'), Q(u - 0.6, F + 0.25, v), FACE['u-'], [1.2, 0.2])
    person(u - 2.4, F, v - 2.2, FACE['u+'], 'stand', true)
    for (const [du, dv, pose] of [[-4.2, 0.4, 'stand'], [-4.0, -0.9, 'kid'], [-4.6, 1.6, 'stand'], [-3.8, 2.6, 'stand']] as const) person(u + du, F, v + dv, FACE['u+'], pose)
  }
  pr.face(signPrint(pr, 'sign:chac', [1.6, 0.24], '#2a221d', '#efe4cc', 'CHAC MOOL'), Q(B.CHACMOOL[0], F + 0.25, (B.CHACMOOL[1] + B.CHACMOOL[3]) / 2), FACE['u-'], [1.2, 0.2])
  person(B.CHACMOOL[0] - 1.4, F, -9.2, FACE['u+'])
  // the codex screens: a page on each face
  for (let k = 0; k < B.CODEX.n; k++) {
    const p = c.idx(`codex-${k + 1}`)
    const part = B.PARTS[p]!
    if (part.kind !== 'box') continue
    const yaw = part.yaw ?? 0
    const at: [number, number, number] = [part.at[0], F + 1.2, part.at[2]]
    pr.face(codexPrint(pr, k), at, yaw, [2.8, 2.2], 0.08)
    pr.face(codexPrint(pr, k + 20), at, yaw + Math.PI, [2.8, 2.2], 0.08)
    if (k % 2 === 0) person(B.CODEX.u0 + 2.8 * (k + 0.5), F, B.CODEX.v - 1.8, FACE['v+'], k % 4 === 0 ? 'kid' : 'stand')
  }
  pr.face(titlePrint(pr, 'title:codex', [3.2, 0.8], '#efe4cc', '#a8322a', 'CÓDICES', 'LIBROS PINTADOS DEL MÉXICO ANTIGUO'), Q(B.CODEX.u0 - 0.4, F + 2.0, B.CODEX.v), FACE['u-'], [3.0, 0.75], 0)
  // the vitrines: jade masks, clay pots, figurines
  B.CASES_E.forEach((u, k) => {
    const y = F + 0.9
    const v = B.CASE_E_V
    const ix = c.idx(`case-e-${k + 1}`)
    const kind = k % 3
    if (kind === 0) {
      c.use(S, 'jade', ix, 'green')
      ball(S, Q(u, y + 0.35, v), 0.22, 8, 6, 1.25)
      c.use(S, 'black', ix, 'steel')
      for (const s of [-0.08, 0.08]) blk(S, u + s - 0.04, v + 0.18, u + s + 0.04, v + 0.22, y + 0.4, y + 0.44)
    } else if (kind === 1) {
      for (let j = 0; j < 3; j++) {
        c.use(S, board(['#b5562f', '#c98a4e', '#8c3f2a'][j]!), ix, 'rust')
        cyl(S, Q(u - 0.35 + j * 0.35, y, v), Q(u - 0.35 + j * 0.35, y + 0.18 + j * 0.06, v), 0.1, 8, 0.15)
        cyl(S, Q(u - 0.35 + j * 0.35, y + 0.18 + j * 0.06, v), Q(u - 0.35 + j * 0.35, y + 0.28 + j * 0.06, v), 0.15, 8, 0.08)
      }
    } else {
      for (let j = 0; j < 3; j++) {
        c.use(S, j === 1 ? 'basalt' : 'stone', ix, 'concrete')
        blk(S, u - 0.4 + j * 0.35, v - 0.06, u - 0.28 + j * 0.35, v + 0.06, y, y + 0.3)
        ball(S, Q(u - 0.34 + j * 0.35, y + 0.36, v), 0.07, 6, 4)
      }
    }
    if (k % 2) person(u, F, v + 1.4, FACE['v-'], k % 3 === 0 ? 'kid' : 'stand')
  })
  // visitors wandering
  const r = rng(91)
  for (let k = 0; k < 14; k++) person(4 + r() * 76, F, -13 + r() * 18, r() * TAU, r() < 0.2 ? 'kid' : 'stand')
  // spotlight cans over the heads, the stela and the Sun Stone (the wing has daylight: no beams drawn)
  for (const [u, v, y, r1] of [[B.OLMECS[0]![0], B.OLMECS[0]![1], F + 2.4, 1.4], [B.OLMECS[1]![0], B.OLMECS[1]![1], F + 2.4, 1.4], [B.STELA.u, B.STELA.v, F + 3.5, 1.0], [B.SUN.u - 0.5, B.SUN.v, F + 3.0, 1.9]] as const) {
    const tu = B.TRUSS_U.reduce((best, t) => (Math.abs(t - u) < Math.abs(best - u) ? t : best), B.TRUSS_U[0]!)
    const lamp = Q(tu, B.TIE - 0.5, v)
    c.use(c.roof, 'black', wing, 'steel')
    cyl(c.roof, Q(tu, B.TIE - 0.11, v), lamp, 0.13, 8)
    void y
    void r1
  }
  // the banners from the ties
  const cols: [string, string][] = [['#2a9d8f', '#efe4cc'], ['#a8322a', '#f2d23c'], ['#e0a53a', '#2a221d'], ['#2a221d', '#3f9a6b']]
  const words = ['MAYA', 'OLMECA', 'MEXICA', 'TOLTECA']
  B.TRUSS_U.forEach((u, k) => {
    if (u < B.XE || u > B.DRAPE_U || k % 2) return
    const j = Math.round(k / 2)
    const [bg, ink] = cols[j % cols.length]!
    const bv = -13
    const key = bannerPrint(pr, words[j % words.length]!, bg, ink, [1.3, 3.4])
    c.use(c.roof, board(bg), wing, 'accent')
    strut(c.roof, Q(u, B.TIE - 0.11, bv - 0.8), Q(u, B.TIE - 0.11, bv + 0.8), 0.06, 0.06)
    for (const dv of [-0.75, 0.75]) strut(c.roof, Q(u, B.TIE - 0.11, bv + dv), Q(u, B.TIE - 0.24, bv + dv), 0.03, 0.03, V_DIR)
    pr.hang(key, Q(u, B.TIE - 0.24 - 1.7, bv), FACE['u+'], [1.3, 3.4], key, 'roof')
  })
}

export { centreOf }
