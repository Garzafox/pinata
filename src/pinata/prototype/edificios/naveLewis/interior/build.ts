// PROTOTYPE — Nave Lewis inside: the build. Every part of ./blueprint.ts laid in Horno 3 L's tile-mosaic paper (the kit's
// Sheet and mosaicMaterial, squared to the nave's frame as Nave Lewis A is) in ./paint.ts's papers; the centre (the
// lobby) drawn here, the west wing's Egypt in ./egipto.ts, the east wing's Mesoamerica in ./meso.ts and its wedding in
// ./boda.ts; round them what the walker never bumps: the roof's steel trusses and lamps, the banners, the prints, the
// crowd. Merged per material:
//   paper, floor, inlay (the paving and the dance floor over the floor), glass (the wall bands, the clerestory, the
//   vitrines, see-through), prints (./prints.ts: one atlas; the roof's own), glow (gold, lamps, unlit), beams (Egypt's
//   spotlights, additive), people (../../interior/people.ts), the roofwork (no sun shadow), three ceilings (hidden from
//   above: the high one, the aisle's, the tomb's), and what turns: the lobby's sign drum and its prints, the gold mask,
//   the wedding's piñata.
import * as THREE from 'three'
import { peopleGeometry, peopleMaterial, type Person } from '../../interior/people'
import type { InteriorBuilt } from '../../interior/types'
import { piecesOf } from '../../kit/massing'
import { mosaicMaterial } from '../../kit/mosaic'
import type { Paint } from '../../kit/paint'
import type { Part, Role, V3 } from '../../kit/parts'
import { Sheet } from '../../kit/sheet'
import { bannerPrint, fasciaPrint, signPrint } from './art'
import * as B from './blueprint'
import { decorBoda, drawBoda } from './boda'
import { decorEgipto, drawEgipto } from './egipto'
import { Beams, type Ctx, FRAME, Glow, Q, TAU, UP, add, ball, blk, cross, cyl, gridGlass, lay, mul, neg, norm, paperOf, rng, strut } from './geo'
import { decorMeso, drawMeso } from './meso'
import { board } from './paint'
import { Prints } from './prints'

const { F, U_DIR, V_DIR, FACE } = B

export function build(): InteriorBuilt {
  for (const p of B.checkInterior()) console.warn(`[naveLewis inside] blueprint: ${p}`)
  const PARTS = B.PARTS
  const idx = (id: string) => PARTS.findIndex((p) => p.id === id)
  const paper = new Sheet()
  const roof = new Sheet()
  const floor = new Sheet()
  const inlay = new Sheet()
  const glass = new Sheet()
  const ceilHi = new Sheet()
  const ceilLo = new Sheet()
  const tomb = new Sheet()
  const drum = new Sheet()
  const mask = new Sheet()
  const pin = new Sheet()
  const glow = new Glow()
  const beams = new Beams()
  const pr = new Prints()
  const people: Person[] = []
  let seed = 1
  const person = (u: number, y: number, v: number, yaw: number, pose: Person['pose'] = 'stand', wave = false) => void people.push({ at: Q(u, y, v), yaw, seed: seed++, pose, wave })
  const use = (sh: Sheet, key: string | Paint, part = 0, role: Role = 'grey', lock = -1) => sh.tag(part, role).use(typeof key === 'string' ? paperOf(key) : key, FRAME, lock)
  const c: Ctx = { paper, roof, glass, inlay, tomb, mask, pin, glow, beams, pr, person, use, idx }

  // ── the parts, kind by kind ──
  PARTS.forEach((p, i) => {
    const key = B.PAPER_OF.get(p.id) ?? 'panel'
    if (drawEgipto(c, p, i) || drawMeso(c, p, i) || drawBoda(c, p, i)) return
    if (B.TWO_FACED.has(p.id)) return twoFaced(p, i)
    if (p.kind === 'wall') return wall(p, i)
    if (p.kind === 'deck') {
      const sh = p.id.startsWith('floor') ? floor : inlay
      use(sh, key, i, p.role)
      for (const piece of piecesOf(p)) lay(sh, piece.geometry, true)
      return
    }
    if (p.kind === 'canopy') {
      const sh = p.id.startsWith('ceiling-aisle') || p.id.startsWith('domo-room') ? ceilLo : ceilHi
      use(sh, key, i, p.role, 1)
      for (const piece of piecesOf(p)) lay(sh, piece.geometry)
      return
    }
    if (p.id.startsWith('doorglass-')) return doorGlass(p, i)
    if (p.id.endsWith('-counter')) return counter(p, i, key)
    if (p.role === 'glass') {
      use(glass, 'glass', i, 'glass')
      for (const piece of piecesOf(p)) lay(glass, piece.geometry)
      return
    }
    use(paper, key, i, p.role)
    for (const piece of piecesOf(p)) lay(paper, piece.geometry, p.kind === 'box')
  })

  /** a door's glass screen: see-through, framed in bronze */
  function doorGlass(p: Part, i: number) {
    if (p.kind !== 'box') return
    use(glass, 'glass', i, 'glass')
    for (const piece of piecesOf(p)) lay(glass, piece.geometry)
    const [sx, sy, sz] = p.size
    const along = sx > sz ? U_DIR : V_DIR
    const len = Math.max(sx, sz)
    const ctr: V3 = [p.at[0], p.at[1], p.at[2]]
    use(paper, 'bronze', i, 'steel')
    const n = Math.max(1, Math.round(len / 1.5))
    for (let k = 0; k <= n; k++) {
      const q = add(ctr, mul(along, -len / 2 + (len * k) / n))
      paper.bar(q, [q[0], q[1] + sy, q[2]], 0.12, 0.16, along)
    }
    for (const y of [p.at[1] + 0.02, p.at[1] + sy - 0.02]) paper.bar(add([ctr[0], y, ctr[2]], mul(along, -len / 2)), add([ctr[0], y, ctr[2]], mul(along, len / 2)), 0.16, 0.1)
  }

  /** a wall: its glass band (see-through) to GLASS_TO, panels over it */
  function wall(p: Extract<Part, { kind: 'wall' }>, i: number) {
    const g = B.GLASS_TO.get(p.id) ?? 0
    const [a, b] = [p.from, p.to]
    const dir = norm([b[0] - a[0], 0, b[1] - a[1]])
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    const mid = (y: number): V3 => [(a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2]
    if (g > 0) {
      use(glass, 'glass', i, 'glass')
      glass.bar(mid(0), mid(Math.min(g, p.height)), len, p.thick, dir)
    }
    if (p.height > g) {
      use(paper, B.PAPER_OF.get(p.id) ?? 'wall', i, p.role)
      paper.bar(mid(g), mid(p.height), len, p.thick, dir)
    }
  }

  /** a wall (or a lintel) between the centre and a wing: its centre's half in the lobby's panels, its wing's half in the
   *  wing's own walls */
  function twoFaced(p: Part, i: number) {
    const t = B.TWO_FACED.get(p.id)!
    let at: V3
    let len: number
    let y0: number
    let y1: number
    if (p.kind === 'wall') {
      at = [(p.from[0] + p.to[0]) / 2, 0, (p.from[1] + p.to[1]) / 2]
      len = Math.hypot(p.to[0] - p.from[0], p.to[1] - p.from[1])
      ;[y0, y1] = [0, p.height]
    } else if (p.kind === 'box') {
      at = [p.at[0], 0, p.at[2]]
      len = p.size[2]
      ;[y0, y1] = [p.at[1], p.at[1] + p.size[1]]
    } else return
    for (const [side, key] of [[-t.wing, t.papers[0]], [t.wing, t.papers[1]]] as const) {
      const q = add(at, mul(U_DIR, (side * 0.3) / 4))
      use(paper, key, i, p.role)
      paper.bar([q[0], y0, q[2]], [q[0], y1, q[2]], 0.15, len, U_DIR)
    }
  }

  /** a stand's counter: its board's colour, a white top */
  function counter(p: Part, i: number, key: string) {
    if (p.kind !== 'box') return
    use(paper, key, i, 'accent')
    for (const piece of piecesOf(p)) lay(paper, piece.geometry, true)
    const h = p.size[1]
    use(paper, 'tableTop', i, 'white')
    paper.bar([p.at[0], p.at[1] + h, p.at[2]], [p.at[0], p.at[1] + h + 0.04, p.at[2]], p.size[0] + 0.06, p.size[2] + 0.06, U_DIR)
  }

  // ── the roof: trusses on the columns, the head beam, the clerestory, the gables and the cross walls closed above ──
  const under = (v: number) => B.yHigh(v) - B.CT
  use(roof, 'steelBlue', idx('ceiling-s-c'), 'steel')
  for (const u of B.TRUSS_U) {
    strut(roof, Q(u, B.TIE, B.IV0), Q(u, B.TIE, B.VC - 0.2), 0.2, 0.22, U_DIR)
    const raf = (v: number) => Q(u, under(v) - 0.13 + 0.05, v)
    strut(roof, raf(B.IV0), raf(B.V_RIDGE), 0.2, 0.26, U_DIR)
    strut(roof, raf(B.V_RIDGE), raf(B.VC), 0.2, 0.26, U_DIR)
    const n = 10
    const vs = Array.from({ length: n + 1 }, (_, k) => B.IV0 + 0.1 + ((B.VC - 0.3 - B.IV0) * k) / n)
    vs.forEach((v, k) => {
      if (k === 0 || k === n) return
      strut(roof, Q(u, B.TIE + 0.1, v), Q(u, under(v) - 0.2, v), 0.12, 0.12, U_DIR)
      const v2 = vs[k + (v < B.V_RIDGE ? 1 : -1)]!
      strut(roof, Q(u, B.TIE + 0.1, v), Q(u, under(v2) - 0.2, v2), 0.1, 0.1, U_DIR)
    })
    strut(roof, Q(u, B.TIE, B.IV0 + 0.1), Q(u, under(B.IV0 + 0.1) - 0.1, B.IV0 + 0.1), 0.14, 0.14, U_DIR)
  }
  const headY = B.yAisle(B.V_HI1) - B.CT - 0.12
  strut(roof, Q(B.IU0, headY, B.VC), Q(B.IU1, headY, B.VC), 0.34, 0.34, V_DIR)
  use(glass, 'glass', idx('ceiling-n-c'), 'glass')
  {
    const v = B.V_HI1 + 0.06
    glass.face([Q(B.IU0, B.yAisle(v), v), Q(B.IU1, B.yAisle(v), v), Q(B.IU1, under(v), v), Q(B.IU0, under(v), v)], neg(V_DIR))
  }
  // the gables over the walls (the high shed's triangle, the aisle's), and both faces of the cross walls over theirs
  const infill = (u: number, out: V3, paperKey: string) => {
    use(ceilHi, paperKey, idx('ceiling-s-c'), 'grey')
    ceilHi.face([Q(u, B.H_HIGH, B.V_HI0), Q(u, under(B.V_RIDGE), B.V_RIDGE), Q(u, under(B.V_HI1), B.V_HI1)], out)
    use(ceilLo, paperKey, idx('ceiling-aisle-c'), 'grey')
    ceilLo.face([Q(u, B.H_NORTH, B.V_HI1), Q(u, B.H_NORTH, B.V_AI1), Q(u, B.yAisle(B.V_HI1) - B.CT, B.V_HI1)], out)
  }
  infill(B.IU0, U_DIR, 'egyptWall')
  infill(B.IU1, neg(U_DIR), 'wall')
  infill(B.XW - 0.15, neg(U_DIR), 'egyptWall')
  infill(B.XW + 0.15, U_DIR, 'wall')
  infill(B.XE - 0.15, neg(U_DIR), 'wall')
  infill(B.XE + 0.15, U_DIR, 'mesoWall')

  // ── high-bay lamps under the ties (not in Egypt: it has its spotlights) ──
  B.TRUSS_U.forEach((u) => {
    if (u < B.XW) return
    use(roof, 'steel', idx('floor-c'), 'steel')
    const v = -4
    cyl(roof, Q(u, B.TIE - 0.11, v), Q(u, B.TIE - 0.9, v), 0.025, 4)
    cyl(roof, Q(u, B.TIE - 1.25, v), Q(u, B.TIE - 0.88, v), 0.42, 8, 0.12, true)
    glow.add(new THREE.SphereGeometry(0.16, 6, 3).translate(...Q(u, B.TIE - 1.2, v)), '#fff1c4')
  })

  // ── the centre: the lobby ──
  const lobbyIx = idx('info-desk')
  // the hero sign, hung from two trusses between the doors and the wings' doorways
  {
    const [ua, ub] = [B.TRUSS_U[13]!, B.TRUSS_U[14]!]
    const v = 0
    use(roof, 'bronze', lobbyIx, 'steel')
    roof.bar(Q((ua + ub) / 2, 7.0, v), Q((ua + ub) / 2, 8.8, v), ub - ua - 0.04, 0.12, U_DIR)
    for (const u of [ua, ub]) strut(roof, Q(u, 8.8, v), Q(u, B.TIE - 0.11, v), 0.04, 0.04, U_DIR)
    pr.face(signPrint(pr, 'sign:hero', [7.4, 1.7], '#3a2a1f', '#f4e9d4', 'NAVE LEWIS', 'CENTRO DE EXPOSICIONES · PARQUE FUNDIDORA', '#c98a4e'), Q((ua + ub) / 2, 7.9, v), FACE['v-'], [7.4, 1.7], 0.1, 'roof')
    pr.face(signPrint(pr, 'sign:hero-back', [7.4, 1.7], '#3a2a1f', '#f4e9d4', 'ISIS Y LA SERPIENTE EMPLUMADA', '← EGIPTO      MESOAMÉRICA →', '#c98a4e'), Q((ua + ub) / 2, 7.9, v), FACE['v+'], [7.4, 1.7], 0.1, 'roof')
  }
  // the turning sign drum
  const drumAt = { u: B.TRUSS_U[15]!, v: -1.5, y0: 6.2, y1: 7.5, w: 2.4 }
  {
    use(roof, 'steel', lobbyIx, 'steel')
    strut(roof, Q(drumAt.u, drumAt.y1, drumAt.v), Q(drumAt.u, B.TIE - 0.11, drumAt.v), 0.05, 0.05, U_DIR)
    use(drum, 'bronze', lobbyIx, 'steel')
    drum.bar(Q(drumAt.u, drumAt.y0, drumAt.v), Q(drumAt.u, drumAt.y1, drumAt.v), drumAt.w, drumAt.w, U_DIR)
    const faces: [string, B.Facing][] = [['BIENVENIDOS', 'v-'], ['MESOAMÉRICA →', 'u+'], ['WELCOME', 'v+'], ['← EGIPTO', 'u-']]
    faces.forEach(([word, f], k) => {
      const key = signPrint(pr, `drum:${word}`, [2.3, 1.2], ['#e2423b', '#a8322a', '#f2d23c', '#1f2a5c'][k]!, k === 2 ? '#2a221d' : k === 3 ? '#f0c54a' : '#fdf6e3', word)
      const d = f === 'v-' ? neg(V_DIR) : f === 'v+' ? V_DIR : f === 'u+' ? U_DIR : neg(U_DIR)
      pr.face(key, add(Q(drumAt.u, (drumAt.y0 + drumAt.y1) / 2, drumAt.v), mul(d, drumAt.w / 2)), FACE[f], [2.3, 1.2], 0.04, 'drum')
    })
  }
  // the information desk's top, its sign, a screen
  {
    const [u0, v0, u1, v1] = B.INFO
    use(paper, 'tableTop', lobbyIx, 'white')
    blk(paper, u0 - 0.05, v0 - 0.05, u1 + 0.05, v1 + 0.05, F + 1.05, F + 1.1)
    pr.face(signPrint(pr, 'sign:info', [4.4, 0.6], '#1f9e9a', '#fdf6e3', 'i  INFORMACIÓN'), Q((u0 + u1) / 2, F + 0.62, v0), FACE['v-'], [4.4, 0.6])
    use(paper, 'steel', lobbyIx, 'steel')
    blk(paper, u0 + 0.6, v1 - 0.4, u0 + 1.2, v1 - 0.25, F + 1.1, F + 1.45)
    pr.face(signPrint(pr, 'sign:screen', [0.56, 0.32], '#2f8fce', '#ffffff', 'MAPA'), Q(u0 + 0.9, F + 1.28, v1 - 0.4), FACE['v-'], [0.54, 0.3])
    person(-14.6, F, -4.5, FACE['v-'])
    person(-16.2, F + 0.06, -7.6, FACE['v+'])
    person(-13.4, F + 0.06, -8.0, FACE['v+'], 'kid')
  }
  // the plaque to the mill, on its lectern: the only trace of the Molino Lewis that's left inside
  {
    const [u0, v0, u1, v1] = B.PLAQUE
    pr.def('plaque', [1.2, 0.8], (g, W, H) => {
      g.fillStyle = '#5a4430'
      g.fillRect(0, 0, W, H)
      g.strokeStyle = '#d6a24a'
      g.lineWidth = H * 0.03
      g.strokeRect(H * 0.06, H * 0.06, W - H * 0.12, H - H * 0.12)
      g.fillStyle = '#e8c27a'
      g.textAlign = 'center'
      g.font = `800 ${H * 0.13}px "Helvetica Neue", Helvetica, Arial, sans-serif`
      g.fillText('MOLINO DE COMBINACIÓN LEWIS', W / 2, H * 0.3)
      g.font = `600 ${H * 0.09}px "Helvetica Neue", Helvetica, Arial, sans-serif`
      for (const [k, line] of ['Lewis Foundry & Machinery · 1956', 'Laminó barra, alambrón y perfiles', 'hasta 1981. Centro de Exposiciones', 'desde 2007.'].entries()) g.fillText(line, W / 2, H * (0.48 + k * 0.12))
    }, '#5a4430')
    // its sloping top, the plaque on it
    use(paper, 'bronze', idx('plaque'), 'steel')
    const top: V3[] = [Q(u0 - 0.1, F + 1.15, v0 - 0.3), Q(u1 + 0.1, F + 1.15, v0 - 0.3), Q(u1 + 0.1, F + 1.3, v1 + 0.1), Q(u0 - 0.1, F + 1.3, v1 + 0.1)]
    paper.face(top, UP)
    const ctr = mul(add(add(top[0]!, top[1]!), add(top[2]!, top[3]!)), 0.25)
    const up = norm([top[3]![0] - top[0]![0], top[3]![1] - top[0]![1], top[3]![2] - top[0]![2]])
    const out = cross(U_DIR, up)
    pr.quad('plaque', add(ctr, mul(out, 0.04)), U_DIR, up, [1.1, 0.7])
    person(u0 + 0.6, F, v0 - 1.2, FACE['v+'])
  }
  // the doors' signs, the Domo's tunnel
  pr.face(signPrint(pr, 'sign:main', [5, 0.9], '#3a2a1f', '#f4e9d4', 'ACCESO PRINCIPAL', undefined, '#c98a4e'), Q(-15, 7.8, -17.0), FACE['v+'], [5, 0.9])
  pr.face(signPrint(pr, 'sign:east', [6, 0.9], '#3a2a1f', '#f4e9d4', 'ACCESO MAESTRANZA', undefined, '#c98a4e'), Q(107, 7.8, -17.0), FACE['v+'], [6, 0.9])
  pr.face(signPrint(pr, 'sign:west', [6, 0.9], '#3a2a1f', '#f0c54a', 'ACCESO BLVD. ACERO', undefined, '#c98a4e'), Q(B.IU0, 7.8, -3), FACE['u+'], [6, 0.9])
  {
    const [u0, u1] = B.DOOR_DOMO
    const v = B.IV1 - 0.08
    use(paper, 'bronze', idx('lintel-domo'), 'steel')
    for (const u of [u0 - 0.1, u1 + 0.1]) blk(paper, u - 0.1, v, u + 0.1, B.IV1, F, B.DOOR_DOMO_H)
    pr.face(signPrint(pr, 'sign:domo', [4.6, 0.8], '#f1f4f7', '#24476b', 'DOMO DE PROYECCIONES'), Q((u0 + u1) / 2, 4.3, B.IV1), FACE['v-'], [4.4, 0.75])
    pr.def('tunnel', [4, 3.4], (g, W, H) => {
      // (round: the tube's mouth; the corners are clear)
      g.beginPath()
      g.ellipse(W / 2, H / 2, W / 2, H / 2, 0, 0, TAU)
      g.clip()
      const grd = g.createRadialGradient(W / 2, H * 0.55, 4, W / 2, H * 0.55, W * 0.6)
      grd.addColorStop(0, '#dfe8ef')
      grd.addColorStop(0.18, '#8fa2b2')
      grd.addColorStop(0.5, '#33414c')
      grd.addColorStop(1, '#1b2228')
      g.fillStyle = grd
      g.fillRect(0, 0, W, H)
      g.strokeStyle = '#c9d4dc'
      g.lineWidth = 3
      for (const k of [0.3, 0.55, 0.8]) {
        g.beginPath()
        g.ellipse(W / 2, H * 0.55, W * 0.5 * k, H * 0.5 * k, 0, 0, TAU)
        g.stroke()
      }
    })
    // the lower tube's mouth in the landing block's north wall: a bronze ring round the tube's dark run to the Domo
    const [, , , b1] = B.LANDING
    const tv = b1 - 0.3
    const ty = B.LANDING_Y + 1.6
    pr.face('tunnel', Q(-8.5, ty, tv), FACE['v-'], [3.2, 3.0])
    use(paper, 'bronze', idx('domo-room-n'), 'steel')
    for (let k = 0; k < 16; k++) {
      const a0 = (k / 16) * TAU
      const a1 = ((k + 1) / 16) * TAU
      const at = (a: number): V3 => add(Q(-8.5, ty, tv - 0.08), add(mul(U_DIR, Math.cos(a) * 1.65), [0, Math.sin(a) * 1.55, 0]))
      strut(paper, at(a0), at(a1), 0.16, 0.16, V_DIR)
    }
    pr.face(signPrint(pr, 'sign:domo-room', [4.6, 0.8], '#f1f4f7', '#24476b', 'DOMO DE PROYECCIONES'), Q(-8.5, B.LANDING_Y + 4.0, tv), FACE['v-'], [4.4, 0.75])
    for (const [u, v, f] of [[-6.2, 22.6, 'v+'], [-5.6, 21.2, 'v+'], [-13.5, 19.0, 'u+']] as const) person(u, B.LANDING_Y, v, FACE[f])
  }
  // the aisle doorways' frames and signs, on the centre's side
  for (const [u, s, word] of [[B.XW + 0.15, 1, '← EGIPTO'], [B.XE - 0.15, -1, 'MESOAMÉRICA →']] as const) {
    pr.face(signPrint(pr, `aisle:${word}`, [3.0, 0.5], '#2a221d', '#f4e9d4', word), Q(u, B.X_AISLE_H + 0.5, (B.X_AISLE[0] + B.X_AISLE[1]) / 2), s > 0 ? FACE['u+'] : FACE['u-'], [2.8, 0.45])
  }
  // the pots' topiary
  B.POTS.forEach(([u, v]) => {
    use(paper, 'topiary', idx('floor-c'), 'green')
    ball(paper, Q(u, F + 0.95, v), 0.42, 8, 6)
  })
  // the taquilla and the shop: fascias, their goods, their staff and queue
  const r = rng(7)
  for (const s of B.STANDS) {
    const d = s.dir
    const yaw = d > 0 ? FACE['v+'] : FACE['v-']
    use(paper, board(s.board), idx(`${s.id}-back`), 'accent')
    blk(paper, s.u - s.w / 2 + 0.06, Math.min(s.vb, s.vb + d * 0.1), s.u + s.w / 2 - 0.06, Math.max(s.vb, s.vb + d * 0.1), F + 2.0, F + 3.05)
    pr.face(fasciaPrint(pr, s.name, s.board, s.ink, s.w - 0.4), Q(s.u, F + 2.55, s.vb + d * 0.1), yaw, [s.w - 0.4, 0.8])
    const vc = s.vb + d * (B.STAND_DEPTH - 0.3)
    const top = F + 1.04
    if (s.goods === 'replicas') {
      // replicas for sale: a gold mask, a little pyramid, an Olmec head, a sun stone
      use(paper, 'gold', idx(`${s.id}-counter`), 'accent')
      ball(paper, Q(s.u - 1.2, top + 0.14, vc), 0.12, 8, 5, 1.2)
      use(paper, 'sandstone', idx(`${s.id}-counter`), 'concrete')
      lay(paper, new THREE.CylinderGeometry(0, 0.22, 0.26, 4).rotateY(Math.PI / 4).translate(...Q(s.u - 0.4, top + 0.13, vc)))
      use(paper, 'basalt', idx(`${s.id}-counter`), 'steel')
      ball(paper, Q(s.u + 0.4, top + 0.15, vc), 0.15, 8, 5)
      use(paper, 'stone', idx(`${s.id}-counter`), 'concrete')
      cyl(paper, Q(s.u + 1.2, top + 0.2, vc - 0.03), Q(s.u + 1.2, top + 0.2, vc + 0.03), 0.18, 12)
    } else {
      use(paper, 'steel', idx(`${s.id}-counter`), 'steel')
      blk(paper, s.u - 0.3, vc - 0.15, s.u + 0.3, vc + 0.15, top, top + 0.3)
    }
    person(s.u + (r() - 0.5) * 1.2, F, s.vb + d * 1.2, yaw)
  }
  for (let k = 0; k < 4; k++) person(-29.6 + (k % 2) * 0.3, F, -13.4 + k * 0.75, FACE['v-'])
  person(-2.4, F, -13.2, FACE['v-'])
  person(-3.4, F, -12.8, FACE['v-'], 'kid')
  // visitors crossing the lobby, people on the benches
  for (let k = 0; k < 14; k++) {
    const u = -35 + r() * 34
    const v = -15 + r() * 26
    if (Math.abs(u + 15) < 3 && v > -7 && v < -3) continue
    person(u, u > -27.4 && u < -6 && v < -7.5 ? F + 0.06 : F, v, r() * TAU, r() < 0.15 ? 'kid' : 'stand', r() < 0.08)
  }
  B.BENCHES.forEach(([u0, v0, u1, v1], k) => {
    person((u0 + u1) / 2 - 0.5, F + 0.45, (v0 + v1) / 2, FACE['v+'], 'sit')
    if (k % 2) person((u0 + u1) / 2 + 0.6, F + 0.45, (v0 + v1) / 2, FACE['v+'], 'sit')
  })

  // ── the vestibules: bronze mullions on their glass, exhibition totems, pots, people ──
  for (const p of PARTS) {
    if (p.kind !== 'wall' || !p.id.startsWith('vest-')) continue
    const i = idx(p.id)
    const [a, b] = [p.from, p.to]
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    const d = norm([b[0] - a[0], 0, b[1] - a[1]])
    const n = Math.max(1, Math.round(len / 1.6))
    use(paper, 'bronze', i, 'steel')
    for (let k = 0; k <= n; k++) {
      const q: V3 = add([a[0], 0, a[1]], mul(d, (len * k) / n))
      paper.bar(q, [q[0], B.VEST_H, q[2]], 0.12, 0.18, d)
    }
    for (const y of [0.25, 3.3, 7.6, B.VEST_H - 0.1]) paper.bar([a[0], y, a[1]], [b[0], y, b[1]], 0.18, 0.12)
  }
  for (const vb of B.VESTIBULES) {
    const [u0, v0, u1, v1] = vb.r
    const ix = idx(`vest-${vb.key}-floor`)
    const y = vb.y
    // two exhibition totems inside the glass, either side of the doors
    const tot = (key: string, u: number, v: number, f: B.Facing) => {
      use(paper, 'steel', ix, 'steel')
      blk(paper, u - 0.5, v - 0.5, u + 0.5, v + 0.5, y, y + 0.08)
      pr.hang(key, Q(u, y + 2.6, v), FACE[f], [1.3, 4.8])
    }
    const egy = bannerPrint(pr, 'EGIPTO', '#1f3f8a', '#f0c54a', [1.3, 4.8])
    const mes = bannerPrint(pr, 'MÉXICO', '#a8322a', '#efe4cc', [1.3, 4.8])
    if (vb.front === 's') {
      const [d0, d1] = vb.door
      tot(egy, d0 - 2.2, v0 + 1.4, 'v-')
      tot(mes, d1 + 2.2, v0 + 1.4, 'v-')
      for (const u of [d0 - 0.9, d1 + 0.9]) {
        use(paper, 'pot', ix, 'white')
        cyl(paper, Q(u, y, v0 + 0.8), Q(u, y + 0.55, v0 + 0.8), 0.32, 10, 0.42)
        use(paper, 'topiary', ix, 'green')
        ball(paper, Q(u, y + 0.95, v0 + 0.8), 0.42, 8, 6)
      }
      const cu = (d0 + d1) / 2
      for (let k = 0; k < 5; k++) person(cu + (r() - 0.5) * (u1 - u0 - 4), y, v0 + 2 + r() * (v1 - v0 - 3), r() * TAU, r() < 0.2 ? 'kid' : 'stand')
      if (vb.key === 'east') pr.face(signPrint(pr, 'sign:boda-east', [2.2, 0.9], '#f8f4ec', '#b5486e', 'BODA ANA & LUIS', 'POR AQUÍ →'), Q(111, 2.2, -17.21), FACE['v-'], [2.0, 0.8])
    } else {
      const [d0, d1] = vb.door
      tot(egy, u0 + 1.4, d0 - 2.2, 'u-')
      tot(egy, u0 + 1.4, d1 + 2.2, 'u-')
      for (let k = 0; k < 3; k++) person(u0 + 2 + r() * (u1 - u0 - 3), y, d0 - 4 + r() * 10, r() * TAU)
    }
  }

  // ── the wings ──
  decorEgipto(c)
  decorMeso(c)
  decorBoda(c)

  // ── the meshes ──
  const paperMat = mosaicMaterial()
  const groundLayer = (k: number) => Object.assign(mosaicMaterial(), { polygonOffset: true, polygonOffsetFactor: -k, polygonOffsetUnits: -2 * k })
  const prints = pr.build()
  const meshes: InteriorBuilt['meshes'] = []
  let triangles = 0
  const push = (m: InteriorBuilt['meshes'][number] | null) => {
    if (!m) return
    meshes.push(m)
    const g = m.geometry
    triangles += (g.index ? g.index.count : g.attributes.position!.count) / 3
  }
  const geo = (layer: string) => prints.geometry(layer)
  push({ geometry: paper.build(), material: paperMat })
  push({ geometry: roof.build(), material: paperMat, shadow: false })
  push({ geometry: floor.build(), material: groundLayer(1) })
  push({ geometry: inlay.build(), material: groundLayer(2) })
  push({ geometry: glass.build(), material: gridGlass() })
  push({ geometry: geo('main')!, material: prints.material })
  push({ geometry: geo('roof')!, material: prints.material, shadow: false })
  push({ geometry: glow.build(), material: new THREE.MeshBasicMaterial({ vertexColors: true }), shadow: false })
  push({ geometry: beams.build(), material: beams.material(), shadow: false })
  push({ geometry: peopleGeometry(people), material: peopleMaterial() })
  push({ geometry: ceilHi.build(), material: paperMat, ceiling: under(B.V_HI1) })
  push({ geometry: ceilLo.build(), material: paperMat, ceiling: B.H_NORTH })
  push({ geometry: tomb.build(), material: paperMat, ceiling: B.TOMB_H - 0.05 })
  // what turns
  const dspin = { pivot: Q(drumAt.u, 0, drumAt.v), axis: UP, rate: TAU / 24 }
  push({ geometry: drum.build(), material: paperMat, spin: dspin })
  push({ geometry: geo('drum')!, material: prints.material, spin: dspin })
  push({ geometry: mask.build(), material: paperMat, spin: { pivot: Q(B.MASK.u, 0, B.MASK.v), axis: UP, rate: TAU / 20 } })
  push({ geometry: pin.build(), material: paperMat, spin: { pivot: Q(B.PINATA.u, 0, B.PINATA.v), axis: UP, rate: TAU / 16 } })
  for (const [k, sh] of Object.entries({ paper, roof, floor, inlay, glass, ceilHi, ceilLo, tomb, drum, mask, pin })) if (sh.untagged) console.warn(`[naveLewis inside] ${sh.untagged} untagged vertices on the ${k} sheet`)
  return { meshes, triangles }
}
