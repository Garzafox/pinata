// PROTOTYPE — Horno 3, variant K (cartón pintado): the per-kind styling. STYLE maps every blueprint kind to how it's
// cut and painted, and paintOf maps a part's material role (plus a few ids) to its paint. This is the reusable half for
// the building skill: a new landmark's blueprint (same kinds and roles) gets the same painted-cardboard look by running
// its parts through STYLE. Plain shapes come from the maquette (../../massing KINDS); the round things (vessels, pipes)
// are lathed and rolled here so they get smooth sides, pasted bands and painting coordinates round them; the sign and
// the banners are cut here too.
import * as THREE from 'three'
import type { Kind, Part, Role } from '../../blueprint'
import { KINDS } from '../../massing'
import { Card, type Paint, faceMap, roundMap } from './card'
import { HEX, PAT } from './paint'
import { signMesh } from './sign'

/** a stable random per id */
export function hashOf(id: string) {
  let h = 2166136261
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619)
  return ((h >>> 0) % 10007) / 10007
}

/** where the pieces go: one Card per role (merged per role into a mesh), and the few meshes with their own material */
export interface Out {
  card: (role: Role) => Card
  extra: { geometry: THREE.BufferGeometry; material: THREE.Material }[]
}

// ── paints ────────────────────────────────────────────────────────────────────────────────────────────────────────

/** the rust steel: A's spirit, orange members and brown platforms, a tone per part */
function rustPaint(p: Part): Paint {
  const rnd = hashOf(p.id)
  const id = p.id
  let color: string = HEX.rust
  if (p.kind === 'stair' || id.startsWith('arm-') || id === 'skip-bridge' || id === 'lone-truss' || id.includes('-arm-')) color = HEX.rustOrange
  else if (p.kind === 'deck' || id.startsWith('frame-girder') || id.endsWith('-strut') || id.startsWith('dust-leg')) color = HEX.rustBrown
  else if (p.kind === 'box' && id.startsWith('gas-door')) color = HEX.rustRed
  return { color, pat: PAT.rust, rnd }
}

/** a part's ground paint, by role (a few ids get their own) */
export function paintOf(p: Part): Paint {
  const rnd = hashOf(p.id)
  switch (p.role) {
    case 'rust':
      return rustPaint(p)
    case 'steel':
      if (p.kind === 'deck') return p.id === 'terrace-deck' ? { color: HEX.charcoal, pat: PAT.grate, rnd } : { color: HEX.rustBrown, pat: PAT.grate, rnd }
      if (p.id === 'entrance') return { color: HEX.grey2, pat: PAT.entrance, rnd }
      if (p.kind === 'pipe' || (p.kind === 'vessel' && Math.max(...p.profile.map(([r]) => r)) < 2)) return { color: HEX.charcoal2, pat: PAT.pipe, rnd }
      return { color: rnd < 0.5 ? HEX.charcoal : HEX.charcoal2, pat: p.kind === 'vessel' ? PAT.plate : PAT.plain, rnd }
    case 'grey':
      return { color: HEX.grey1, pat: p.kind === 'hall' ? PAT.hall : PAT.louvre, rnd }
    case 'bluegrey':
      return { color: HEX.bluegrey, pat: PAT.office, rnd }
    case 'glass':
      if (p.id === 'office-solar') return { color: HEX.solar, pat: PAT.solar, rnd }
      return { color: HEX.glass, pat: PAT.glass, rnd }
    case 'concrete':
      if (p.kind === 'deck') return { color: HEX.paving, pat: PAT.paving, rnd }
      if (p.kind === 'rock') return { color: HEX.rock, pat: PAT.rust, rnd }
      return { color: HEX.concrete, pat: PAT.plain, rnd }
    case 'white':
      return { color: HEX.white, pat: PAT.plain, rnd }
    case 'green':
      return { color: HEX.green, pat: PAT.plant, rnd }
    case 'accent':
      return { color: HEX.ochre, pat: PAT.plain, rnd }
  }
}

/** the paint of a piece of another role inside a part (a deck's railings, a slope's retaining wall, the disc's glass) */
function pieceRole(p: Part, role: Role): Paint {
  if (role === p.role) return paintOf(p)
  const rnd = hashOf(p.id + role)
  if (role === 'accent') return { color: HEX.ochre, pat: PAT.plain, rnd }
  if (role === 'glass') return { color: HEX.glass, pat: PAT.glass, rnd }
  if (role === 'concrete') return { color: HEX.concrete, pat: PAT.plain, rnd }
  if (role === 'steel') return { color: HEX.charcoal2, pat: PAT.plain, rnd }
  return paintOf({ ...p, role } as Part)
}

/** a massing piece set straight onto the cards, painted flat per face */
function plain(p: Part, out: Out) {
  const pieces = (KINDS[p.kind] as (q: Part) => { role: Role; geometry: THREE.BufferGeometry }[])(p)
  for (const piece of pieces) out.card(piece.role).soup(piece.geometry, pieceRole(p, piece.role))
}

// ── the kinds ─────────────────────────────────────────────────────────────────────────────────────────────────────

type Styler<K extends Kind> = (p: Extract<Part, { kind: K }>, out: Out) => void

export const STYLE: { [K in Kind]: Styler<K> } = {
  vessel: (p, out) => {
    const paint = paintOf(p)
    const rMax = Math.max(...p.profile.map(([r]) => r))
    // round steel gets smooth sides (at least 14), the octagonal hearth house keeps its facets
    const sides = p.role === 'grey' && (p.sides ?? 16) <= 10 ? p.sides! : Math.max(p.sides ?? 16, rMax > 3 ? 18 : 12)
    const band: Paint = { color: HEX.seam, pat: PAT.rust, rnd: paint.rnd }
    out.card(p.role).lathe(p.at, p.profile, sides, paint, { yaw: p.yaw, bands: p.bands?.map((y) => y - p.at[1]), band })
    // a tall slender stack gets its ladder, up the south side to where it ends
    const top = p.profile[p.profile.length - 1]![1]
    if (p.role === 'steel' && rMax < 2.2 && top > 40) ladder(out.card('rust'), p.at, p.profile, top)
  },

  pipe: (p, out) => {
    const paint = paintOf(p)
    out.card(p.role).tube(p.points, p.r, paint, { sides: p.r > 1 ? 14 : p.r > 0.7 ? 10 : 8, closed: p.closed })
  },

  truss: (p, out) => plain(p, out),
  beam: (p, out) => plain(p, out),
  deck: (p, out) => plain(p, out),
  stair: (p, out) => plain(p, out),
  box: (p, out) => plain(p, out),
  hall: (p, out) => {
    plain(p, out)
    // a big clad hall gets a few wide bands: card ledges pasted round its walls every panel row, and an eaves fascia
    if (p.eaves < 8) return
    const card = out.card(p.role)
    const ledge: Paint = { color: HEX.greyDark, pat: PAT.plain, rnd: hashOf(p.id + 'ledge') }
    const c = Math.cos(p.yaw)
    const s = Math.sin(p.yaw)
    const W = (x: number, y: number, z: number) => new THREE.Vector3(p.at[0] + x * c + z * s, (p.base ?? 0) + y, p.at[1] - x * s + z * c)
    const hw = p.width / 2
    const hl = p.length / 2
    const rows = Math.max(1, Math.round(p.eaves / 4.75))
    for (let k = 1; k <= rows; k++) {
      const y = (p.eaves * k) / rows - (k === rows ? 0.35 : 0)
      const d = k === rows ? 0.45 : 0.28
      const t = k === rows ? 0.7 : 0.3
      const ring = [W(-hw - d, y, -hl - d), W(hw + d, y, -hl - d), W(hw + d, y, hl + d), W(-hw - d, y, hl + d)]
      const inner = [W(-hw, y, -hl), W(hw, y, -hl), W(hw, y, hl), W(-hw, y, hl)]
      // round the long walls and the free (north) gable; the south gable meets the hearth house
      for (const i of [3, 0, 1]) {
        const j = (i + 1) % 4
        const up = new THREE.Vector3(0, t, 0)
        card.quad(ring[i]!, ring[j]!, ring[j]!.clone().add(up), ring[i]!.clone().add(up), ledge)
        card.quad(inner[i]!.clone().add(up), ring[i]!.clone().add(up), ring[j]!.clone().add(up), inner[j]!.clone().add(up), ledge)
        card.quad(inner[j]!, ring[j]!, ring[i]!, inner[i]!, ledge)
      }
    }
  },
  disc: (p, out) => plain(p, out),
  slope: (p, out) => plain(p, out),
  wall: (p, out) => plain(p, out),
  canopy: (p, out) => plain(p, out),
  rock: (p, out) => plain(p, out),

  sign: (p, out) => {
    out.extra.push(signMesh(p))
  },

  flags: (p, out) => {
    // H's banners: pennants of coloured card, swallow-tailed, hung from a dark rod on brackets off the wall behind
    const COLOURS = ['#e2457e', '#f2c230', '#6cbf4a', '#ef7d32', '#3b7fd0', '#9a5ccf', '#27b0b3']
    const a = new THREE.Vector3(...p.from)
    const b = new THREE.Vector3(...p.to)
    const along = b.clone().sub(a).normalize()
    const outward = new THREE.Vector3(along.z, 0, -along.x) // the wall is behind (toward −outward)
    if (outward.z < 0 && Math.abs(outward.z) > Math.abs(outward.x)) outward.negate()
    const rod = out.card('steel')
    const rodPaint: Paint = { color: HEX.charcoal2, pat: PAT.plain, rnd: 0.3 }
    const pad = along.clone().multiplyScalar(p.size[0] * 0.8)
    const r0 = a.clone().sub(pad).addScaledVector(outward, 0.12)
    const r1 = b.clone().add(pad).addScaledVector(outward, 0.12)
    rod.tube([r0.toArray(), r1.toArray()], 0.07, rodPaint, { sides: 6 })
    for (const t of [0, 0.5, 1]) {
      const q = r0.clone().lerp(r1, t)
      rod.tube([q.toArray(), q.clone().addScaledVector(outward, -0.4).toArray()], 0.06, rodPaint, { sides: 5 })
    }
    const [w, h] = p.size
    const notch = w * 0.45
    const shape: [number, number][] = [[-w / 2, 0], [w / 2, 0], [w / 2, -h], [0, -h + notch], [-w / 2, -h]]
    const card = out.card('accent')
    for (let k = 0; k < p.count; k++) {
      const c = a.clone().lerp(b, p.count > 1 ? k / (p.count - 1) : 0.5).addScaledVector(outward, 0.14)
      const paint: Paint = { color: COLOURS[k % COLOURS.length]!, pat: PAT.banner, rnd: hashOf(`flag${k}`) }
      // a slight hand-hung swing: each one turned a few degrees
      const tilt = (hashOf(`tilt${k}`) - 0.5) * 0.06
      const P = (x: number, y: number, off: number) =>
        c.clone().addScaledVector(along, x + y * tilt).add(new THREE.Vector3(0, y, 0)).addScaledVector(outward, off)
      const map = (tri: THREE.Vector3[]) => tri.map((q) => [q.clone().sub(c).dot(along), c.y - q.y] as [number, number])
      const front = shape.map(([x, y]) => P(x, y, 0.03))
      const back = shape.map(([x, y]) => P(x, y, -0.03))
      // front (fan from the top corners; the outline is convex but for the notch, so fan from the notch's apex)
      const apex = 3
      for (let i = 0; i < shape.length; i++) {
        const i0 = (apex + i + 1) % shape.length
        const i1 = (apex + i + 2) % shape.length
        if (i0 === apex || i1 === apex) continue
        card.tri([front[apex]!, front[i0]!, front[i1]!], paint, map)
        card.tri([back[apex]!, back[i1]!, back[i0]!], paint, map)
      }
      for (let i = 0; i < shape.length; i++) {
        const j = (i + 1) % shape.length
        card.quad(front[i]!, back[i]!, back[j]!, front[j]!, { ...paint, pat: PAT.plain }, faceMap)
      }
    }
  },
}

/** a cat ladder up a round stack: two ochre-rust stiles on stand-offs, a rung every 0.9 m (card strips) */
function ladder(card: Card, at: [number, number, number], profile: [number, number][], top: number) {
  const paint: Paint = { color: HEX.rust, pat: PAT.plain, rnd: 0.4 }
  const rAt = (y: number) => {
    for (let i = 1; i < profile.length; i++) {
      const [r0, y0] = profile[i - 1]!
      const [r1, y1] = profile[i]!
      if (y <= y1 && y1 > y0) return r0 + ((r1 - r0) * Math.max(0, y - y0)) / (y1 - y0)
    }
    return profile[profile.length - 1]![0]
  }
  const y0 = 2.5
  const y1 = top - 1
  const off = 0.45
  const P = (side: number, y: number, extra = 0) => new THREE.Vector3(at[0] + side * 0.28, at[1] + y, at[2] + rAt(y) + off + extra)
  for (const s of [-1, 1]) card.tube([P(s, y0).toArray(), P(s, y1).toArray()], 0.05, paint, { sides: 4 })
  for (let y = y0 + 0.5; y < y1; y += 0.9) {
    const a = P(-1, y)
    const b = P(1, y)
    const d = new THREE.Vector3(0, 0.04, 0)
    card.quad(a.clone().sub(d), b.clone().sub(d), b.clone().add(d), a.clone().add(d), paint)
  }
  for (let y = y0; y < y1; y += 6) for (const s of [-1, 1]) card.tube([P(s, y).toArray(), P(s, y, -off - 0.05).toArray()], 0.05, paint, { sides: 4 })
}

/** one part → its painted pieces */
export function style(p: Part, out: Out) {
  ;(STYLE[p.kind] as Styler<Kind>)(p as never, out)
}

export { roundMap }
