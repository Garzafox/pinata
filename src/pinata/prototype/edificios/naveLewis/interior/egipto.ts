// PROTOTYPE — Nave Lewis inside: the west wing's Egypt (the Egyptian half of 2007's "Isis y la Serpiente Emplumada"),
// drawn round its parts (./blueprint.ts egipto()): the temple pylon at its door, the obelisks, two seated colossi, the
// gold mask turning in its case, three anthropoid coffins in vitrines, the Giza plateau's model, the walk-through tomb
// (its painted walls, the ka guardians, the granite sarcophagus, a lost Lotería card), Anubis, the sphinx, hieroglyph
// walls and vitrines of small things, spotlights and their beams in the dark, banners, visitors.
import * as THREE from 'three'
import type { Part, V3 } from '../../kit/parts'
import { YAW_U } from '../info'
import { COFFIN, COFFIN_L, COFFIN_W, MUERTE, bannerPrint, glyphPrint, lidPrint, loteriaPrint, signPrint, titlePrint } from './art'
import * as B from './blueprint'
import { type Ctx, Q, TAU, add, ball, blk, cyl, frustum, lay, mul, printOn, rng, strut } from './geo'
import { board } from './paint'

const { F, U_DIR, V_DIR, FACE } = B
const NEMES = { tile: [0.12, 0.1] as [number, number], color: '#2350a8', alt: '#e3b23c', share: 0.5, spread: 0.04, gap: 0.86 }

/** the parts it draws itself (true), or leaves to the plain paper (false) */
export function drawEgipto(c: Ctx, p: Part, i: number): boolean {
  const id = p.id
  if (id.startsWith('pylon-')) return pylon(c, p, i), true
  if (/^obelisk-\d$/.test(id)) return obelisk(c, p, i), true
  if (/^colossus-\d$/.test(id)) return colossus(c, p, i), true
  if (id.startsWith('guardian-')) return guardian(c, p, i), true
  if (id === 'anubis') return anubis(c, i), true
  if (id === 'sphinx') return sphinx(c, i), true
  return false
}

/** a block part's middle in the nave frame (u, v) */
export const centreOf = (p: Part): [number, number] => {
  if (p.kind !== 'box') return [0, 0]
  const [x, , z] = p.at
  return [U_DIR[0] * x + U_DIR[2] * z, V_DIR[0] * x + V_DIR[2] * z]
}

/** a pylon tower: battered on its sides, a cornice over it, its face carved with a procession */
function pylon(c: Ctx, p: Part, i: number) {
  if (p.kind !== 'box') return
  const [u, v] = centreOf(p)
  const [du, dv] = [p.size[0] / 2, p.size[2] / 2]
  const r: B.R4 = [u - du, v - dv, u + du, v + dv]
  const top = F + B.PYLON_H
  c.use(c.paper, 'sandstone', i, 'concrete')
  frustum(c.paper, r, F, top - 0.55, [0, 0.25], [0.3, 0.3])
  // the torus moulding and the cavetto cornice
  c.use(c.paper, 'sandstone', i, 'concrete')
  frustum(c.paper, [r[0], r[1] + 0.2, r[2] - 0.15, r[3] - 0.2], top - 0.55, top, [0, -0.25], [-0.25, -0.25])
  c.use(c.paper, board('#1f3f8a'), i, 'accent')
  blk(c.paper, r[0] + 0.02, r[1] + 0.28, r[2] - 0.2, r[3] - 0.28, top - 0.62, top - 0.55)
  // the relief on its face (toward the centre, +u): kept vertical, its face isn't battered
  const key = glyphPrint(c.pr, `pylon:${p.id}`, [dv * 2 - 0.9, 5.2], 7 + i, { figures: true })
  c.pr.face(key, Q(r[2], F + 3.3, v), FACE['u+'], [dv * 2 - 0.9, 5.2])
  // a flagpole's banner down its front, as the temples had
  c.use(c.roof, 'wood', i, 'accent')
  strut(c.roof, Q(r[2] + 0.12, F, v), Q(r[2] + 0.12, top + 1.2, v), 0.08, 0.08)
}

function obelisk(c: Ctx, p: Part, i: number) {
  if (p.kind !== 'box') return
  const [u, v] = centreOf(p)
  const h = 0.42
  const y0 = F + 0.7
  const y1 = y0 + B.OBELISK_H
  c.use(c.paper, 'redGranite', i, 'rust')
  frustum(c.paper, [u - h, v - h, u + h, v + h], y0, y1, [0.14, 0.14], [0.14, 0.14])
  c.use(c.paper, 'gold', i, 'accent')
  const g = new THREE.CylinderGeometry(0, 0.28 * Math.SQRT2, 0.55, 4, 1).rotateY(Math.PI / 4).rotateY(YAW_U).translate(...Q(u, y1 + 0.275, v))
  lay(c.paper, g)
  // its column of glyphs on the face toward the way in, following the taper
  const key = glyphPrint(c.pr, 'obelisk', [0.42, 4.6], 31, { bg: '#9a4a3c' })
  const lo = Q(u + h, y0 + 0.3, v)
  const hi = Q(u + h - 0.14, y1 - 0.3, v)
  printOn(c.pr, key, mul(add(lo, hi), 0.5), U_DIR, [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]], [0.42, 4.6])
}

/** a seated colossus facing +u (the way in): throne, legs, arms on the thighs, the striped headcloth, the double crown */
function colossus(c: Ctx, p: Part, i: number) {
  if (p.kind !== 'box') return
  const [cu, v] = centreOf(p)
  const u = cu + 0.1
  const b = F + 0.5
  const S = c.paper
  c.use(S, 'sandstone', i, 'concrete')
  blk(S, u - 1.4, v - 1.0, u - 0.2, v + 1.0, b, b + 1.6)
  blk(S, u - 1.4, v - 1.0, u - 0.95, v + 1.0, b + 1.6, b + 2.7)
  for (const s of [-1, 1]) {
    blk(S, u + 0.45, v + s * 0.05, u + 0.95, v + s * 0.55, b, b + 1.45)
    blk(S, u + 0.4, v + s * 0.05, u + 1.15, v + s * 0.58, b, b + 0.22)
    // the forearms on the thighs, the upper arms
    blk(S, u - 0.35, v + s * 0.56, u + 0.85, v + s * 0.76, b + 1.75, b + 1.95)
    strut(S, Q(u - 0.4, b + 3.0, v + s * 0.66), Q(u - 0.3, b + 1.9, v + s * 0.66), 0.22, 0.22)
  }
  blk(S, u - 0.4, v - 0.56, u + 0.95, v + 0.56, b + 1.35, b + 1.78)
  frustum(S, [u - 0.65, v - 0.58, u + 0.05, v + 0.58], b + 1.75, b + 3.1, [0, 0.05], [-0.12, -0.12])
  // the head and the false beard
  blk(S, u - 0.55, v - 0.27, u + 0.05, v + 0.27, b + 3.1, b + 3.75)
  blk(S, u - 0.02, v - 0.07, u + 0.08, v + 0.07, b + 2.9, b + 3.2)
  // the headcloth: striped, round the head and down to the chest
  c.use(S, NEMES, i, 'accent')
  frustum(S, [u - 0.72, v - 0.52, u - 0.15, v + 0.52], b + 2.85, b + 3.85, [0.05, 0], [0.2, 0.2])
  for (const s of [-1, 1]) blk(S, u - 0.15, v + s * 0.3, u + 0.05, v + s * 0.5, b + 2.75, b + 3.55)
  // the double crown
  c.use(S, 'white', i, 'white')
  cyl(S, Q(u - 0.3, b + 3.75, v), Q(u - 0.3, b + 4.55, v), 0.28, 10, 0.14)
  c.use(S, 'templeRed', i, 'accent')
  cyl(S, Q(u - 0.3, b + 3.75, v), Q(u - 0.3, b + 4.0, v), 0.36, 10, 0.34, true)
  // the face's eyes, painted
  c.use(S, 'black', i, 'steel')
  for (const s of [-1, 1]) blk(S, u + 0.05, v + s * 0.1 - 0.05, u + 0.07, v + s * 0.1 + 0.05, b + 3.5, b + 3.55)
  // the cartouche on the throne's side
  const key = glyphPrint(c.pr, 'throne', [1.0, 1.3], 41)
  c.pr.face(key, Q(u - 0.8, b + 0.8, v - 1.0), FACE['v-'], [1.0, 1.3])
  c.pr.face(key, Q(u - 0.8, b + 0.8, v + 1.0), FACE['v+'], [1.0, 1.3])
}

/** a ka guardian (the black and gold statues at Tutankhamun's burial chamber): standing, staff in hand, facing +u */
function guardian(c: Ctx, p: Part, i: number) {
  if (p.kind !== 'box') return
  const [u, v] = centreOf(p)
  const S = c.paper
  c.use(S, 'black', i, 'steel')
  blk(S, u - 0.35, v - 0.4, u + 0.35, v + 0.4, F, F + 0.18)
  for (const s of [-1, 1]) blk(S, u - 0.1 + (s > 0 ? 0.2 : 0), v + s * 0.06, u + 0.1 + (s > 0 ? 0.2 : 0), v + s * 0.2, F + 0.18, F + 1.05)
  frustum(S, [u - 0.13, v - 0.24, u + 0.13, v + 0.24], F + 1.35, F + 1.9, [0, 0], [-0.05, -0.05])
  blk(S, u - 0.11, v - 0.11, u + 0.11, v + 0.11, F + 1.9, F + 2.15)
  c.use(S, 'gold', i, 'accent')
  frustum(S, [u - 0.16, v - 0.24, u + 0.2, v + 0.24], F + 1.0, F + 1.38, [0.02, 0.05], [0.05, 0.05])
  c.use(S, NEMES, i, 'accent')
  frustum(S, [u - 0.17, v - 0.17, u + 0.02, v + 0.17], F + 1.82, F + 2.3, [0.03, 0], [0.04, 0.04])
  c.use(S, 'gold', i, 'accent')
  strut(S, Q(u + 0.25, F + 0.18, v - 0.32), Q(u + 0.25, F + 2.2, v - 0.32), 0.05, 0.05)
  blk(S, u - 0.12, v - 0.24, u + 0.14, v + 0.24, F + 1.82, F + 1.9)
}

/** Anubis standing, black with a gold collar, his jackal's head and tall ears, facing +u (the tomb's visitors) */
function anubis(c: Ctx, i: number) {
  const [u, v] = B.ANUBIS
  const S = c.paper
  c.use(S, 'egyptPlinth', i, 'steel')
  blk(S, u - 0.5, v - 0.6, u + 0.5, v + 0.6, F, F + 0.3)
  c.use(S, 'black', i, 'steel')
  for (const s of [-1, 1]) blk(S, u - 0.12 + (s > 0 ? 0.22 : 0), v + s * 0.06, u + 0.1 + (s > 0 ? 0.22 : 0), v + s * 0.22, F + 0.3, F + 1.3)
  frustum(S, [u - 0.16, v - 0.28, u + 0.16, v + 0.28], F + 1.6, F + 2.3, [0, 0], [-0.06, -0.06])
  blk(S, u - 0.14, v - 0.13, u + 0.14, v + 0.13, F + 2.3, F + 2.55)
  // the snout and the ears
  frustum(S, [u + 0.1, v - 0.07, u + 0.42, v + 0.07], F + 2.33, F + 2.47, [0, 0.05], [0.02, 0.02])
  for (const s of [-1, 1]) cyl(S, Q(u - 0.05, F + 2.5, v + s * 0.09), Q(u - 0.08, F + 2.88, v + s * 0.11), 0.07, 4, 0.01)
  c.use(S, 'gold', i, 'accent')
  frustum(S, [u - 0.2, v - 0.3, u + 0.24, v + 0.3], F + 1.25, F + 1.62, [0.02, 0.05], [0.06, 0.06])
  cyl(S, Q(u, F + 2.22, v), Q(u, F + 2.32, v), 0.3, 10)
  // the was sceptre
  strut(S, Q(u + 0.32, F + 0.3, v - 0.36), Q(u + 0.32, F + 2.5, v - 0.36), 0.05, 0.05)
}

/** the sphinx: a lion lying on its plinth, paws forward, the king's head in its headcloth, facing +u */
function sphinx(c: Ctx, i: number) {
  const [u0, v0, u1, v1] = B.SPHINX
  const vc = (v0 + v1) / 2
  const b = F + 0.5
  const S = c.paper
  c.use(S, 'sandstone', i, 'concrete')
  frustum(S, [u0 + 0.35, vc - 0.8, u1 - 1.7, vc + 0.8], b, b + 1.15, [0.25, 0], [0.12, 0.12])
  blk(S, u1 - 1.8, vc - 0.75, u1 - 0.95, vc + 0.75, b, b + 1.5)
  for (const s of [-1, 1]) blk(S, u1 - 1.0, vc + s * 0.25, u1 - 0.32, vc + s * 0.65, b, b + 0.32)
  blk(S, u1 - 1.6, vc - 0.3, u1 - 1.0, vc + 0.3, b + 1.5, b + 2.05)
  c.use(S, NEMES, i, 'accent')
  frustum(S, [u1 - 1.75, vc - 0.5, u1 - 1.2, vc + 0.5], b + 1.3, b + 2.2, [0.05, 0], [0.18, 0.18])
  // the tail along its flank
  c.use(S, 'sandstone', i, 'concrete')
  strut(S, Q(u0 + 0.4, b + 0.15, vc + 0.82), Q(u0 + 2.2, b + 0.2, vc + 0.82), 0.1, 0.1)
}

/** a coffin in its vitrine: the anthropoid lid extruded from its outline, gold and painted, a print of its face on top */
function coffin(c: Ctx, u: number, v: number, y: number, k: number) {
  const shape = new THREE.Shape()
  COFFIN.forEach(([x, hw], j) => (j ? shape.lineTo(x, hw) : shape.moveTo(x, hw)))
  for (const [x, hw] of [...COFFIN].reverse()) shape.lineTo(x, -hw)
  const h = 0.3
  const g = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false }).rotateX(-Math.PI / 2).rotateY(YAW_U).translate(...Q(u, y, v))
  c.use(c.paper, 'gold', c.idx(`coffin-case-${k + 1}`), 'accent')
  lay(c.paper, g)
  c.pr.quad(lidPrint(c.pr, k), Q(u, y + h + 0.04, v), U_DIR, V_DIR, [COFFIN_L, COFFIN_W])
}

/** the room: everything but its parts' own blocks */
export function decorEgipto(c: Ctx) {
  const { pr, person } = c
  const S = c.paper
  const wing = c.idx('floor-w')
  // the title over the door, on the centre's side, between the pylon's towers
  pr.face(titlePrint(pr, 'title:egipto', [5.6, 1.5], '#1f2a5c', '#f0c54a', 'EGIPTO', 'ISIS Y LA SERPIENTE EMPLUMADA · EL EGIPTO DE LOS FARAONES'), Q(B.XW + 0.15, 5.6, -3), FACE['u+'], [5.6, 1.5])
  // the gold mask turning in its case on a little stand
  {
    const { u, v } = B.MASK
    const y = F + 1.0
    const M = c.mask
    const ix = c.idx('mask-case')
    c.use(M, 'black', ix, 'steel')
    cyl(M, Q(u, y, v), Q(u, y + 0.25, v), 0.08, 8)
    c.use(M, 'gold', ix, 'accent')
    cyl(M, Q(u, y + 0.25, v), Q(u, y + 0.29, v), 0.32, 14)
    ball(M, Q(u + 0.02, y + 0.62, v), 0.17, 10, 8, 1.3)
    cyl(M, Q(u + 0.12, y + 0.36, v), Q(u + 0.14, y + 0.46, v), 0.035, 6)
    c.use(M, NEMES, ix, 'accent')
    cyl(M, Q(u - 0.06, y + 0.32, v), Q(u - 0.06, y + 0.86, v), 0.3, 12, 0.2)
    for (const s of [-1, 1]) blk(M, u + 0.02, v + s * 0.17 - 0.06, u + 0.12, v + s * 0.17 + 0.06, y + 0.3, y + 0.62)
    c.use(M, 'black', ix, 'steel')
    for (const s of [-1, 1]) blk(M, u + 0.17, v + s * 0.06 - 0.03, u + 0.19, v + s * 0.06 + 0.03, y + 0.66, y + 0.69)
    c.use(M, 'gold', ix, 'accent')
    blk(M, u + 0.08, v - 0.03, u + 0.2, v + 0.03, y + 0.84, y + 0.92)
    pr.face(signPrint(pr, 'sign:mask', [1.4, 0.3], '#1f2a5c', '#f0c54a', 'MÁSCARA FUNERARIA'), Q(u + 0.8, F + 0.6, v), FACE['u+'], [1.3, 0.28])
  }
  // the coffins in their cases
  B.COFFINS.forEach((u, k) => {
    coffin(c, u, B.COFFIN_V, F + 0.62, k)
    pr.face(signPrint(pr, `sign:coffin-${k}`, [1.6, 0.26], '#1f2a5c', '#f0c54a', ['ATAÚD DE NESMIN', 'ATAÚD DE TJAYASETIMU', 'ATAÚD DE PADIAMÓN'][k]!), Q(u, F + 0.35, B.COFFIN_V + 0.75), FACE['v+'], [1.5, 0.24])
  })
  // the Giza model: the three pyramids, the little sphinx, the Nile along its east edge
  {
    const [u0, v0, u1, v1] = B.GIZA
    const top = F + 0.8
    const ix = c.idx('giza')
    const pyr = (u: number, v: number, r: number, h: number) => lay(S, new THREE.CylinderGeometry(0, r, h, 4, 1).rotateY(Math.PI / 4).rotateY(YAW_U).translate(...Q(u, top + h / 2, v)))
    c.use(S, 'sandstone', ix, 'concrete')
    pyr(-90, -4.4, 2.1, 2.6)
    pyr(-87.2, -1.2, 1.9, 2.45)
    pyr(-85.7, 0.6, 0.85, 1.05)
    blk(S, -86.6, -5.4, -85.9, -5.1, top, top + 0.22)
    c.use(S, board('#3f8fb0'), ix, 'glass')
    blk(S, u1 - 0.9, v0 + 0.3, u1 - 0.35, v1 - 0.3, top, top + 0.02)
    c.use(S, board('#6c9a4a'), ix, 'green')
    blk(S, u1 - 1.4, v0 + 0.3, u1 - 0.9, v1 - 0.3, top, top + 0.02)
    pr.face(signPrint(pr, 'sign:giza', [3.4, 0.4], '#1f2a5c', '#f0c54a', 'PIRÁMIDES DE GUIZA'), Q(u1, F + 0.45, (v0 + v1) / 2), FACE['u+'], [3.2, 0.38])
    for (const [du, dv, f, pose] of [[1.2, -2.5, 'u-', 'kid'], [1.3, 0.5, 'u-', 'stand'], [-1.5, -4.8, 'v+', 'kid'], [-3.5, 2.6, 'v-', 'stand']] as const) person((u0 + u1) / 2 + du + (du > 0 ? 4.5 : 0), F, (v0 + v1) / 2 + dv, FACE[f], pose)
  }
  // the tomb: its façade, the paintings inside, its roof (a ceiling), the sarcophagus's lid, the card
  {
    const [t0, s0, t1, s1] = B.TOMB
    const tix = c.idx('tomb-s')
    // the façade: a doorway frame with a cornice, glyph columns either side
    c.use(S, 'sandstone', c.idx('tomb-e-1'), 'concrete')
    for (const v of [B.TOMB_IN[0] - 0.25, B.TOMB_IN[1] + 0.25]) blk(S, t1 + 0.2, v - 0.25, t1 + 0.45, v + 0.25, F, F + 2.6)
    blk(S, t1 + 0.2, B.TOMB_IN[0] - 0.6, t1 + 0.5, B.TOMB_IN[1] + 0.6, F + 2.6, F + 3.0)
    const gk = glyphPrint(pr, 'tomb-face', [2.4, 2.6], 53)
    pr.face(gk, Q(t1 + 0.2, F + 1.6, s0 + 2.2), FACE['u+'], [2.4, 2.6])
    pr.face(gk, Q(t1 + 0.2, F + 1.6, s1 - 1.4), FACE['u+'], [2.0, 2.6])
    pr.face(titlePrint(pr, 'title:tomb', [3.2, 0.7], '#2a221d', '#f0c54a', 'LA TUMBA', 'VALLE DE LOS REYES · RECORRIDO'), Q(t1 + 0.2, F + 3.05 - 0.0, (B.TOMB_IN[0] + B.TOMB_IN[1]) / 2), FACE['u+'], [3.0, 0.65], 0.34)
    // the paintings on the walls' inner faces
    const wall = (key: string, at: V3, yaw: number, size: [number, number]) => pr.face(key, at, yaw, size)
    const paint = (k: number, w: number) => glyphPrint(pr, `tomb-wall:${k}`, [w, 2.6], 60 + k, { bg: '#efe0b0', figures: k % 2 === 0 })
    wall(paint(0, 7.2), Q((B.TOMB_MID + t1) / 2, F + 1.6, s0 + 0.2), FACE['v+'], [7.2, 2.6])
    wall(paint(1, 3.0), Q(B.TOMB_MID + 1.8, F + 1.6, s1 - 0.2), FACE['v-'], [3.0, 2.6])
    wall(paint(2, 9.2), Q((t0 + B.TOMB_MID) / 2, F + 1.6, s0 + 0.2), FACE['v+'], [9.2, 2.6])
    wall(paint(3, 9.2), Q((t0 + B.TOMB_MID) / 2, F + 1.6, s1 - 0.2), FACE['v-'], [9.2, 2.6])
    wall(paint(4, 11), Q(t0 + 0.2, F + 1.6, (s0 + s1) / 2), FACE['u+'], [11, 2.6])
    wall(paint(5, 3.4), Q(B.TOMB_MID - 0.2, F + 1.6, s1 - 2.3), FACE['u-'], [3.4, 2.6])
    // its roof: sandstone over a starry ceiling
    c.use(c.tomb, 'sandstone', tix, 'concrete')
    blk(c.tomb, t0 - 0.3, s0 - 0.3, t1 + 0.3, s1 + 0.3, B.TOMB_H, B.TOMB_H + 0.25)
    c.use(c.tomb, 'starCeiling', tix, 'bluegrey', 1)
    c.tomb.face([Q(t0, B.TOMB_H - 0.03, s0), Q(t1, B.TOMB_H - 0.03, s0), Q(t1, B.TOMB_H - 0.03, s1), Q(t0, B.TOMB_H - 0.03, s1)], [0, -1, 0])
    // the sarcophagus's lid, the card on the offering table and its glint
    const [a0, b0, a1, b1] = B.SARCOPHAGUS
    pr.quad(lidPrint(pr, 2), Q((a0 + a1) / 2, F + 1.15 + 0.04, (b0 + b1) / 2), U_DIR, V_DIR, [COFFIN_L * 1.3, COFFIN_W * 1.3])
    const [o0, p0, o1, p1] = B.OFFERING
    pr.quad(loteriaPrint(pr, 'LA MUERTE', '14', MUERTE), Q((o0 + o1) / 2, F + 0.74, (p0 + p1) / 2), U_DIR, V_DIR, [0.5, 0.75])
    c.glow.add(new THREE.OctahedronGeometry(0.12, 0).translate(...Q((o0 + o1) / 2 + 0.3, F + 1.15, (p0 + p1) / 2)), '#fff3a0')
    // canopic jars and a gold shrine in the antechamber
    c.use(S, 'gold', tix, 'accent')
    blk(S, t1 - 2.4, s0 + 0.5, t1 - 1.2, s0 + 1.5, F, F + 1.3)
    c.use(S, 'egyptPlinth', tix, 'steel')
    blk(S, t1 - 4.4, s0 + 0.4, t1 - 3.0, s0 + 1.0, F, F + 0.5)
    for (let k = 0; k < 4; k++) {
      c.use(S, 'sandstone', tix, 'concrete')
      cyl(S, Q(t1 - 4.25 + k * 0.35, F + 0.5, s0 + 0.7), Q(t1 - 4.25 + k * 0.35, F + 0.85, s0 + 0.7), 0.12, 8, 0.1)
      ball(S, Q(t1 - 4.25 + k * 0.35, F + 0.92, s0 + 0.7), 0.09, 6, 4)
    }
    person(t1 - 3.5, F, (s0 + s1) / 2 + 1.0, FACE['v-'])
    person(t1 - 5.2, F, (s0 + s1) / 2 - 1.5, FACE['u-'], 'kid')
    person(t0 + 4.5, F, (s0 + s1) / 2 + 2.5, FACE['v-'])
  }
  // the hieroglyph walls in the aisle: a procession on their south faces, columns of text on the north
  B.GLYPH_WALLS.forEach(([a, b], k) => {
    const w = Math.abs(b - a) - 0.4
    pr.face(glyphPrint(pr, `glyph-wall-s:${k}`, [w, 3.0], 70 + k, { figures: true }), Q((a + b) / 2, F + 1.65, B.GLYPH_V - 0.15), FACE['v-'], [w, 3.0])
    pr.face(glyphPrint(pr, `glyph-wall-n:${k}`, [w, 3.0], 80 + k), Q((a + b) / 2, F + 1.65, B.GLYPH_V + 0.15), FACE['v+'], [w, 3.0])
    person((a + b) / 2 - 1.5, F, B.GLYPH_V - 1.8, FACE['v+'])
    person((a + b) / 2 + 2.0, F, B.GLYPH_V - 2.2, FACE['v+'], k === 1 ? 'kid' : 'stand', k === 0)
  })
  // the friezes on the blacked-out walls: the south wall and the aisle's north wall
  for (let u = -118; u < -42; u += 10) {
    if (u > B.TOMB[0] - 4 && u < B.TOMB[2] + 4) continue
    pr.face(glyphPrint(pr, `frieze-s:${u}`, [8, 2.4], 90 + Math.round(u), { figures: Math.round(u / 10) % 2 === 0 }), Q(u + 4, F + 3.2, B.IV0), FACE['v+'], [8, 2.4])
  }
  for (let u = -120; u < -42; u += 12) pr.face(glyphPrint(pr, `frieze-n:${u % 3}`, [9, 1.6], 120 + (u % 3), { figures: u % 2 === 0 }), Q(u + 5, F + 3.3, B.IV1), FACE['v-'], [9, 1.6])
  // the vitrines' little things: canopic jars, scarabs, ushabtis, jewels
  B.CASES_W.forEach((u, k) => {
    const y = F + 0.9
    const v = B.CASE_V
    const ix = c.idx(`case-w-${k + 1}`)
    const kind = k % 4
    for (let j = 0; j < 3; j++) {
      const uj = u - 0.4 + j * 0.4
      if (kind === 0) {
        c.use(S, 'sandstone', ix, 'concrete')
        cyl(S, Q(uj, y, v), Q(uj, y + 0.28, v), 0.09, 8, 0.07)
        ball(S, Q(uj, y + 0.33, v), 0.07, 6, 4)
      } else if (kind === 1) {
        c.use(S, 'lapis', ix, 'accent')
        ball(S, Q(uj, y + 0.06, v), 0.1, 8, 4, 0.6)
      } else if (kind === 2) {
        c.use(S, board(['#3f9a8f', '#2350a8', '#e3b23c'][j]!), ix, 'accent')
        blk(S, uj - 0.05, v - 0.05, uj + 0.05, v + 0.05, y, y + 0.3)
        ball(S, Q(uj, y + 0.35, v), 0.055, 6, 4)
      } else {
        c.glow.add(new THREE.TorusGeometry(0.1, 0.025, 4, 10).rotateX(Math.PI / 2).translate(...Q(uj, y + 0.03, v)), '#f2c54a')
      }
    }
    if (k % 2 === 0) person(u + 0.3, F, v - 1.4, FACE['v+'], k % 4 === 0 ? 'kid' : 'stand')
  })
  // the sphinx's label, the colossi's visitors, the guide
  pr.face(signPrint(pr, 'sign:sphinx', [1.8, 0.3], '#1f2a5c', '#f0c54a', 'ESFINGE'), Q(B.SPHINX[2], F + 0.28, (B.SPHINX[1] + B.SPHINX[3]) / 2), FACE['u+'], [1.6, 0.28])
  person(-44.5, F, -3.2, FACE['u-'], 'stand', true)
  for (const [u, v, f, pose] of [[-45.5, -10.4, 'u-', 'stand'], [-45.3, 3.8, 'u-', 'kid'], [-54.2, -4.6, 'u-', 'stand'], [-54.4, -1.4, 'u-', 'stand'], [-57.8, -3.4, 'u+', 'kid'], [-68, -8.4, 'v-', 'stand'], [-74.5, -8.2, 'v-', 'stand'], [-65.4, -8.5, 'v-', 'kid'], [-63, 8.6, 'v+', 'stand'], [-58.4, 10.6, 'u-', 'stand'], [-97.6, -8.0, 'u-', 'stand'], [-80, -2, 'u-', 'stand'], [-100, 2, 'v+', 'stand']] as const)
    person(u, F, v, FACE[f], pose)
  const r = rng(77)
  for (let k = 0; k < 12; k++) person(-120 + r() * 78, F, -15 + r() * 21, r() * TAU, r() < 0.2 ? 'kid' : 'stand')

  // the spotlights: a can under a truss's tie over each piece, its beam down onto it (the room is dark)
  const spots: [number, number, number, number][] = [
    [B.MASK.u, B.MASK.v, F + 1.6, 0.8], [B.COLOSSI[0]![0], B.COLOSSI[0]![1], F + 3.5, 1.6], [B.COLOSSI[1]![0], B.COLOSSI[1]![1], F + 3.5, 1.6],
    ...B.COFFINS.map((u): [number, number, number, number] => [u, B.COFFIN_V, F + 1.0, 1.3]),
    [-89, -3, F + 1.5, 2.6], [B.TOMB[2] + 0.6, -6, F + 2.2, 1.6], [-63, 10.8, F + 2.0, 2.0], [B.ANUBIS[0], B.ANUBIS[1], F + 2.0, 0.9],
    ...B.OBELISKS.map(([u, v]): [number, number, number, number] => [u, v, F + 5.0, 0.7]),
    ...B.GLYPH_WALLS.map(([a, b]): [number, number, number, number] => [(a + b) / 2, B.GLYPH_V - 1.5, F + 1.8, 2.4]),
  ]
  for (const [u, v, y, r1] of spots) {
    const tu = B.TRUSS_U.reduce((best, t) => (Math.abs(t - u) < Math.abs(best - u) ? t : best), B.TRUSS_U[0]!)
    const lv = v > B.VC ? B.VC - 0.6 : v
    const top = Q(tu, B.TIE - 0.11, lv)
    c.use(c.roof, 'black', wing, 'steel')
    cyl(c.roof, top, Q(tu, B.TIE - 0.5, lv), 0.13, 8)
    const lamp = Q(tu, B.TIE - 0.5, lv)
    c.glow.add(new THREE.CircleGeometry(0.1, 8).rotateX(Math.PI / 2).translate(lamp[0], lamp[1] - 0.01, lamp[2]), '#ffe9b0')
    c.beams.cone(lamp, Q(u, y - 1.2, v), 0.12, r1)
  }
  // the banners from the ties
  const cols: [string, string][] = [['#1f3f8a', '#f0c54a'], ['#a8322a', '#f4e9d4'], ['#c98a1e', '#1f2a5c']]
  const words = ['EGIPTO', 'KEMET', 'ISIS', 'NILO']
  B.TRUSS_U.forEach((u, k) => {
    if (u > B.XW || k % 2) return
    const [bg, ink] = cols[(k / 2) % cols.length]!
    const bv = -13
    const key = bannerPrint(pr, words[(k / 2) % words.length]!, bg, ink, [1.3, 3.4])
    c.use(c.roof, board(bg), wing, 'accent')
    strut(c.roof, Q(u, B.TIE - 0.11, bv - 0.8), Q(u, B.TIE - 0.11, bv + 0.8), 0.06, 0.06)
    for (const dv of [-0.75, 0.75]) strut(c.roof, Q(u, B.TIE - 0.11, bv + dv), Q(u, B.TIE - 0.24, bv + dv), 0.03, 0.03, V_DIR)
    pr.hang(key, Q(u, B.TIE - 0.24 - 1.7, bv), FACE['u+'], [1.3, 3.4], key, 'roof')
  })
}
