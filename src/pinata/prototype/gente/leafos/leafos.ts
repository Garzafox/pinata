// PROTOTYPE — throwaway look test (see ../gente.ts): Leafos from Viva Piñata, the game's own model
// (docs/reference/humans/VP/3D/Leafos, an OBJ rip in a T-pose), rigged to the humans' shared skeleton so she walks,
// idles and waves with the same clips as the garden's own people, for comparing their movement with hers. Her joints
// were measured off the mesh (slices and close-ups; the table below is in the OBJ's own units), the mesh is weighted
// to them (bone volumes, a softmax, spread over the mesh, as ../../humano/body.ts does it for the built figures), and
// the arms are then lowered from the T-pose into the kit's slight A-pose, which becomes her rest: the clips assume
// arms hanging at the sides. Node-safe: baked on the dev server (see ../../paper/bake.ts).
// The bare copy (leafosBare, ./bare.ts) is for studying her proportions and skin: a body and head rebuilt round the
// parts of her the game's model shows (her lower face, her lower legs and feet; see real), on the same rig.
import * as THREE from 'three'
import { BONES, type BoneDef, type Figure, type Piece, type Proxy, SIMPLIFY, cross, ellProxy, norm, sub, tubeProxy } from '../../humano/body'
import type { Part, V3 } from '../../paper/sdf'
import { type Char, type Look, PRETTY_TAPER, bareObj } from './bare'
import { J, K, type Obj, S, objX, objY, objZ } from './frame'
import { LIP_WEIGHT } from './lips'
import { MeshField, RayGrid, capped } from './meshField'

// the rip is kept out of git (.gitignore: docs/reference/humans/VP/), so a clean clone (the deploy) has no such file: a
// static import would fail its build, a glob just finds nothing, and only the dev server and its bakes go looking
const OBJ: Record<string, string> = import.meta.env.DEV
  ? import.meta.glob<string>('../../../../../docs/reference/humans/VP/3D/Leafos/Leafos.obj', { eager: true, query: '?raw', import: 'default' })
  : {}

/** the OBJ's text; throws where the reference isn't on disk (a clean clone, a production build) */
function reference(): string {
  const text = Object.values(OBJ)[0]
  if (!text) throw new Error('Leafos: docs/reference/humans/VP/3D/Leafos/Leafos.obj is missing (kept out of git); her looks need it on disk')
  return text
}

const CORE = { pelvis: [0, 19.5, 0.3], spine: [0, 23, 0.3], chest: [0, 27, 0], neck: [0, 33.5, -0.3], head: [0, 35.5, -0.2] } as const
const side = (p: readonly number[], s: number) => K(s > 0 ? p[0]! : -p[0]!, p[1]!, p[2]!)

/** how far the arms come down from the T-pose (rad, about the forward axis): the upper arm, then the forearm on it */
const LOWER = { upperarm: 1.08, forearm: 0.2 }

const SIDES = [1, -1] as const
const N = (s: number) => (s > 0 ? 'R' : 'L')

/** the pivots before the arms come down (bones rest unrotated at their pivots, as in BONES) */
function tPivots(): Map<string, V3> {
  const P = new Map<string, V3>(Object.entries(CORE).map(([n, p]) => [n, K(p[0], p[1], p[2])]))
  for (const s of SIDES) {
    const n = N(s)
    P.set(`upperarm${n}`, side(J.shoulder, s))
    P.set(`forearm${n}`, side(J.elbow, s))
    P.set(`hand${n}`, side(J.wrist, s))
    P.set(`fingers${n}`, side(J.knuckle, s))
    P.set(`thumb${n}`, side(J.thumb, s))
    P.set(`thigh${n}`, side(J.hip, s))
    P.set(`shin${n}`, side(J.knee, s))
    P.set(`foot${n}`, side(J.ankle, s))
    P.set(`toes${n}`, side(J.ball, s))
  }
  return P
}

/** an ellipsoid proxy with its radii given along the OBJ's axes (x across, y up, z forward) */
const ell = (c: readonly number[], r: V3): Proxy => ellProxy(K(c[0]!, c[1]!, c[2]!), [r[2] * S, r[1] * S, r[0] * S])
const tub = (s: number, pts: (readonly number[])[], r: number[]): Proxy => tubeProxy([{ pts: pts.map((p) => side(p, s)), r: r.map((x) => x * S) }])

/** per bone, a rough volume in her shape (value 1 on her surface, as body.ts's): the trousers are wide, the gloves long */
function proxies(): Map<string, Proxy> {
  const P = new Map<string, Proxy>([
    ['pelvis', ell([0, 19.5, 0.3], [4.5, 3.0, 3.5])],
    ['spine', ell([0, 23.5, 0.3], [3.3, 2.5, 2.8])],
    ['chest', ell([0, 28.5, 0], [5.0, 4.5, 3.8])],
    ['neck', tubeProxy([{ pts: [K(0, 32.5, -0.3), K(0, 35, -0.3)], r: [1.2 * S, 1.2 * S] }])],
    ['head', ell([0, 42, -0.5], [7, 8, 6.5])],
  ])
  for (const s of SIDES) {
    const n = N(s)
    P.set(`upperarm${n}`, tub(s, [J.shoulder, J.elbow], [1.8, 1.0]))
    P.set(`forearm${n}`, tub(s, [J.elbow, J.wrist], [1.2, 1.0]))
    P.set(`hand${n}`, tub(s, [J.wrist, J.knuckle], [1.3, 1.3]))
    P.set(`fingers${n}`, tub(s, [J.knuckle, J.fingertip], [1.0, 0.8]))
    P.set(`thumb${n}`, tub(s, [J.thumb, J.thumbTip], [0.6, 0.5]))
    P.set(`thigh${n}`, tub(s, [J.hip, J.knee], [2.6, 2.4]))
    P.set(`shin${n}`, tub(s, [J.knee, J.ankle], [2.4, 1.0]))
    P.set(`foot${n}`, tub(s, [J.ankle, J.ball], [1.3, 1.3]))
    P.set(`toes${n}`, tub(s, [J.ball, J.toeTip], [1.0, 0.8]))
  }
  return P
}

/** the OBJ's materials → the stage's piece keys (see ./paint.ts) */
const KEYS: Record<string, string> = {
  'Tex_0026_0.dds.004': 'cloth',
  'Tex_0020_0.dds.004': 'skin',
  Material: 'hair',
  'Tex_0016_0.dds': 'eyes',
}

function parse(text: string): Obj {
  const o: Obj = { v: [], vt: [], vn: [], groups: new Map() }
  let tris: [number, number, number][] = []
  for (const line of text.split('\n')) {
    const w = line.trim().split(/\s+/)
    if (w[0] === 'v') o.v.push(K(+w[1]!, +w[2]!, +w[3]!))
    else if (w[0] === 'vt') o.vt.push([+w[1]!, +w[2]!])
    else if (w[0] === 'vn') o.vn.push([+w[3]!, +w[2]!, -w[1]!])
    else if (w[0] === 'usemtl') {
      const key = KEYS[w[1]!] ?? 'cloth'
      tris = o.groups.get(key) ?? []
      o.groups.set(key, tris)
    } else if (w[0] === 'f') {
      const c = w.slice(1).map((t) => {
        const [a, b, n] = t.split('/')
        return [+a! - 1, +b! - 1, +n! - 1] as [number, number, number]
      })
      for (let i = 1; i + 1 < c.length; i++) tris.push(c[0]!, c[i]!, c[i + 1]!)
    }
  }
  return o
}

/** the triangles' connected pieces (by shared OBJ vertex): each position's piece */
function pieces(o: Obj): Int32Array {
  const root = new Int32Array(o.v.length).map((_, i) => i)
  const find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i]!)))
  for (const tris of o.groups.values()) for (let i = 0; i < tris.length; i += 3) for (let e = 1; e < 3; e++) root[find(tris[i + e]![0])] = find(tris[i]![0])
  return root.map((_, i) => find(i))
}

// Each is sized to the open edge its real neighbour ends in (measured: the face's top edge under the mask spans 7.5 ×
// 7.7 at y 38, centred 0.7 forward; the neckline 5.3 × 4.3; the midriff's top 5.2 × 3.7 at y 26.8 and its bottom
// 6.5 × 4.8 at y 21.8; each shin's top 1.9 across at y 10.2, 1.3 forward; the arm's skin ends at 5.5 and 14.4 out),
// a little larger: each of her open edges is closed with a flat patch, and the stand-in must swallow that patch whole,
// or its rim shows as a crease; the smooth union (`k`, OBJ units) then eases her skin into the stand-in.
/**
 * Her real parts, for the bare copy (./bare.ts): the lower face (chin, jaw, cheeks and lips up to just under her eyes,
 * where the mask began, with the neck above y 33.8) and the lower legs and feet (below her trousers' hem), each closed
 * across its open edges as a distance field; and the lips' paint at any point near the face (0 skin … 1 lip, ./lips.ts).
 */
export interface Real {
  face: (k: number) => Part
  /** her lower legs and feet below `cut` (default her trousers' hem, y 5.5; 2.6: just the feet, below the ankle) */
  feet: (k: number, cut?: number) => Part
  lipAt: (x: number, y: number, z: number) => number
}
function real(o: Obj, taper = 0): Real {
  const root = pieces(o)
  const loY = new Map<number, number>()
  const hiZ = new Map<number, number>()
  o.v.forEach((p, i) => {
    const r = root[i]!
    loY.set(r, Math.min(loY.get(r) ?? Infinity, objY(p)))
    hiZ.set(r, Math.max(hiZ.get(r) ?? -Infinity, objZ(p)))
  })
  const all = o.groups.get('skin') ?? []
  const face: [number, number, number][] = []
  const legs: [number, number, number][] = []
  for (let i = 0; i < all.length; i += 3) {
    const t = [all[i]![0], all[i + 1]![0], all[i + 2]![0]] as [number, number, number]
    const r = root[t[0]]!
    const ys = t.map((v) => objY(o.v[v]!))
    // the face and neck (not the mask above y 36, nor the hair clips behind), from the neck's cut up
    if (loY.get(r)! < 36 && hiZ.get(r)! > -2.5 && Math.min(...ys) >= 33.8 && Math.max(...t.map((v) => Math.abs(objX(o.v[v]!)))) <= 4.6) face.push(t)
    // the lower legs and feet: the leg pieces (they reach the floor), below y 5.5, the skin she shows under her
    // trousers' hem (her own ankles; above it her shin is a straight stick, never meant to be seen)
    if (loY.get(r)! < 1 && Math.max(...ys) < 5.5) legs.push(t)
  }
  // (the jaw slimmed toward the chin: across narrowed by up to `taper` below y 37.5)
  const pts = taper ? o.v.map((p): V3 => [p[0], p[1], p[2] * (1 - taper * Math.min(1, Math.max(0, (37.5 - objY(p)) / 2.5)))]) : o.v
  const faceField = new MeshField(pts, capped(pts, face), 0.03)
  // (one field per cut height, made when first asked for)
  const feetFields = new Map<number, MeshField>()
  const feetAt = (cut: number) => {
    let m = feetFields.get(cut)
    if (!m) {
      const below = legs.filter((t) => Math.max(...t.map((v) => objY(pts[v]!))) < cut)
      m = new MeshField(pts, capped(pts, below), 0.03)
      feetFields.set(cut, m)
    }
    return m
  }
  const real = face.length
  return {
    face: (k) => faceField.part('realface', k),
    feet: (k, cut = 5.5) => feetAt(cut).part('realfeet', k),
    lipAt: (x, y, z) => {
      const n = faceField.nearest(x, y, z)
      if (!n || n.tri >= real || n.d > 0.3 * S) return 0
      const w = face[n.tri]!.map((v) => LIP_WEIGHT[v] ?? 0)
      return w[0]! * n.u + w[1]! * n.v + w[2]! * n.w
    },
  }
}

/**
 * A character's own pieces' bones, by key (see Char in ./bare.ts): a list (a skirt on the pelvis alone, jewellery on the
 * chest or head), 'hair', 'top' (a blouse: the arms' bones on the sleeves, the torso's elsewhere, never the legs'), or
 * { like: key } (lying on another piece, a necklace on the blouse: each vertex moves as that piece's nearest vertex does;
 * rigid on the chest, it sank under the blouse where the shoulders moved it)
 */
export type BoneRules = Record<string, string[] | 'hair' | 'top' | { like: string }>

/** which bones a vertex may take: hard lines between regions (the legs apart, the face on the head), blended after */
function allowed(p: V3, key: string, rules: BoneRules = {}): string[] | 'hair' {
  const rule = rules[key]
  if (rule === 'top') {
    if (Math.abs(p[2]) >= 4.2 * S && p[1] >= 26 * S) return ['chest', ...['upperarm', 'forearm'].map((b) => b + N(p[2]))]
    return ['pelvis', 'spine', 'chest', 'neck', 'upperarmR', 'upperarmL']
  }
  if (Array.isArray(rule)) return rule
  if (key === 'hair' || key === 'bareHair') return 'hair'
  // the head, and the chin in front of the neck
  if (key === 'eyes' || key === 'bareEyes' || key === 'bareBrows' || key === 'bareLashes' || key === 'bareEyePaint' || key === 'bareMouthPaint' || p[1] >= 36 * S || (p[1] >= 34.6 * S && p[0] > 2 * S)) return ['head']
  const n = N(p[2])
  if (Math.abs(p[2]) >= 4.2 * S && p[1] >= 26 * S) return ['chest', ...['upperarm', 'forearm', 'hand', 'fingers', 'thumb'].map((b) => b + n)]
  if (p[1] <= 17.8 * S) return ['pelvis', ...['thigh', 'shin', 'foot', 'toes'].map((b) => b + n)]
  return ['pelvis', 'spine', 'chest', 'neck', 'head', 'upperarmR', 'upperarmL', 'thighR', 'thighL']
}

const TAU = 0.12
/** how far each joint's handover is spread over the mesh (kit units; body.ts: 0.015 skin, 0.045 cloth) */
const BLEND = 0.04

/** Weights per OBJ vertex, over every bone: the proxies' softmax within the vertex's region, spread over the mesh. */
function weights(o: Obj, rules?: BoneRules): Float32Array {
  const nb = BONES.length
  const idx = new Map(BONES.map((b, i) => [b.name, i]))
  const P = proxies()
  const key = new Array<string>(o.v.length).fill('cloth')
  for (const [k, tris] of o.groups) for (const t of tris) key[t[0]] = k
  let W = new Float32Array(o.v.length * nb)
  o.v.forEach((p, v) => {
    const a = allowed(p, key[v]!, rules)
    if (a === 'hair') {
      // the hair rides the head, and hangs from the chest below the chin (the ponytail, the locks on the shoulders)
      const t = Math.min(1, Math.max(0, (p[1] - 31 * S) / (5 * S)))
      W[v * nb + idx.get('head')!] = t * t * (3 - 2 * t)
      W[v * nb + idx.get('chest')!] = 1 - t * t * (3 - 2 * t)
      return
    }
    const vals = a.map((b) => P.get(b)!(...p))
    const lo = Math.min(...vals)
    let sum = 0
    const e = vals.map((x) => Math.exp(-(x - lo) / TAU))
    for (const x of e) sum += x
    a.forEach((b, k) => (W[v * nb + idx.get(b)!] = e[k]! / sum))
  })
  // spread over the mesh (neighbours by OBJ vertex, so the UV and normal seams don't split it)
  const nbr = o.v.map(() => new Set<number>())
  let edge = 0
  let edges = 0
  for (const tris of o.groups.values())
    for (let i = 0; i < tris.length; i += 3)
      for (let e = 0; e < 3; e++) {
        const a = tris[i + e]![0]
        const b = tris[i + ((e + 1) % 3)]![0]
        if (a === b) continue
        nbr[a]!.add(b)
        nbr[b]!.add(a)
        edge += Math.hypot(...sub(o.v[a]!, o.v[b]!))
        edges++
      }
  edge /= edges
  const steps = Math.min(120, Math.ceil((BLEND / edge) ** 2))
  let next = new Float32Array(W.length)
  const list = nbr.map((s) => [...s])
  for (let it = 0; it < steps; it++) {
    for (let v = 0; v < o.v.length; v++) {
      const ns = list[v]!
      for (let k = 0; k < nb; k++) {
        let m = 0
        for (const j of ns) m += W[j * nb + k]!
        next[v * nb + k] = ns.length ? 0.5 * W[v * nb + k]! + (0.5 * m) / ns.length : W[v * nb + k]!
      }
    }
    ;[W, next] = [next, W]
  }
  // pieces lying on others: each part of one (a bead) takes, whole, the weights of the vertex of the piece under it
  // nearest its middle (vertex by vertex, the beads sheared where the blouse's weights change fast, over the shoulders)
  const root = pieces(o)
  for (const [k, rule] of Object.entries(rules ?? {})) {
    if (typeof rule !== 'object' || Array.isArray(rule)) continue
    const under = [...new Set((o.groups.get(rule.like) ?? []).map((t) => t[0]))]
    if (!under.length) continue
    const parts = new Map<number, number[]>()
    for (const t of o.groups.get(k) ?? []) {
      const r = root[t[0]]!
      const list = parts.get(r) ?? []
      if (!list.includes(t[0])) list.push(t[0])
      parts.set(r, list)
    }
    for (const vs of parts.values()) {
      const m = [0, 1, 2].map((i) => vs.reduce((a, v) => a + o.v[v]![i]!, 0) / vs.length)
      let best = under[0]!
      let bd = Infinity
      for (const u of under) {
        const q = o.v[u]!
        const d = (m[0]! - q[0]) ** 2 + (m[1]! - q[1]) ** 2 + (m[2]! - q[2]) ** 2
        if (d < bd) {
          bd = d
          best = u
        }
      }
      for (const v of vs) W.copyWithin(v * nb, best * nb, best * nb + nb)
    }
  }
  return W
}

/** the rigid move of each bone that lowers the arms (identity for the rest) */
function lowering(piv: Map<string, V3>): THREE.Matrix4[] {
  const about = (at: V3, angle: number) =>
    new THREE.Matrix4().makeTranslation(...at).multiply(new THREE.Matrix4().makeRotationX(angle)).multiply(new THREE.Matrix4().makeTranslation(-at[0], -at[1], -at[2]))
  const M = new Map<string, THREE.Matrix4>()
  for (const s of SIDES) {
    const n = N(s)
    const upper = about(piv.get(`upperarm${n}`)!, s * LOWER.upperarm)
    // the elbow where the upper arm has taken it
    const elbow = new THREE.Vector3(...piv.get(`forearm${n}`)!).applyMatrix4(upper)
    const lower = about([elbow.x, elbow.y, elbow.z], s * LOWER.forearm).multiply(upper)
    M.set(`upperarm${n}`, upper)
    for (const b of ['forearm', 'hand', 'fingers', 'thumb']) M.set(b + n, lower)
  }
  return BONES.map((b) => M.get(b.name) ?? new THREE.Matrix4())
}

export type LeafosVariant = 'leafos' | 'leafosF3'

/**
 * The rebuilt one (kept from the rounds of review; the others were dropped): the pretty finish (a heart-shaped face,
 * painted anime eyes and mouth), the swept lock hair, legs built to the ankle with a fuller calf and ankle over her real
 * feet, in the game's outfit.
 */
const F3: Look = { pretty: true, hair: 'swept', legs: 'chunky' }

/**
 * `dressed`: the game's model; `F3`: rebuilt bare-headed round her real feet, in the game's outfit (./bare.ts)
 */
export function buildLeafos(mode: 'dressed' | 'F3' = 'dressed'): Figure<LeafosVariant> {
  const src = parse(reference())
  const o = mode === 'dressed' ? src : bareObj(real(src, PRETTY_TAPER), F3, src)
  return rigged(o, mode === 'dressed' ? 'leafos' : 'leafosF3')
}

/**
 * Another character on F3's body (her heart face, painted eyes and mouth, legs built to the ankle over Leafos's real
 * feet), in her own hair and clothes (Char), rigged as Leafos is, her own pieces by `rules`.
 */
export function buildOnF3<V extends string>(variant: V, char: Char, rules: BoneRules, after?: AfterRest): Figure<V> {
  const src = parse(reference())
  return rigged(bareObj(real(src, PRETTY_TAPER), { pretty: true, hair: null, legs: 'chunky' }, undefined, char), variant, rules, after)
}

/**
 * Pieces made after the rig, in the rest pose (kit units), each riding one bone: things that lie on the finished
 * surfaces (a necklace on the blouse, where the arms' coming down has already moved the cloth), given a ray caster over
 * the rest pose of the pieces `over` (the nearest hit: how far, and the surface's normal facing back along the ray).
 */
export interface AfterRest {
  over: string[]
  build: (cast: (o: V3, d: V3, maxT: number) => { t: number; n: V3 } | null) => { key: string; geo: THREE.BufferGeometry; color: V3[]; bone: string }[]
}

/** the mesh record rigged: weighted to her skeleton, the arms lowered to the rest pose, split into pieces by key */
function rigged<V extends string>(o: Obj, variant: V, rules?: BoneRules, after?: AfterRest): Figure<V> {
  const W = weights(o, rules)
  const nb = BONES.length
  const piv = tPivots()
  const moves = lowering(piv)
  // the rest: every vertex and normal carried by its weighted bones' moves (linear blend, as the skinning will)
  const at = new THREE.Vector3()
  const acc = new THREE.Vector3()
  const rest = o.v.map((p, v) => {
    acc.set(0, 0, 0)
    for (let k = 0; k < nb; k++) {
      const w = W[v * nb + k]!
      if (w > 1e-5) acc.addScaledVector(at.set(...p).applyMatrix4(moves[k]!), w)
    }
    return acc.toArray() as V3
  })
  const normalMoves = moves.map((m) => new THREE.Matrix3().setFromMatrix4(m))
  // the top four bones per OBJ vertex
  const top = o.v.map((_, v) => {
    const order = BONES.map((_, k) => k)
      .filter((k) => W[v * nb + k]! > 1e-4)
      .sort((a, b) => W[v * nb + b]! - W[v * nb + a]!)
      .slice(0, 4)
    const sum = order.reduce((s, k) => s + W[v * nb + k]!, 0)
    return order.map((k) => [k, W[v * nb + k]! / sum] as const)
  })

  const pieces: Piece[] = []
  for (const [key, tris] of o.groups) {
    // one three.js vertex per distinct position / uv / normal triple
    const ids = new Map<string, number>()
    const pos: number[] = []
    const uv: number[] = []
    const nor: number[] = []
    const si: number[] = []
    const sw: number[] = []
    const col: number[] = []
    const index: number[] = []
    const nv = new THREE.Vector3()
    const tmp = new THREE.Vector3()
    for (const [v, t, n] of tris) {
      const id = `${v}/${t}/${n}`
      let i = ids.get(id)
      if (i === undefined) {
        i = ids.size
        ids.set(id, i)
        pos.push(...rest[v]!)
        uv.push(...(o.vt[t] ?? [0, 0]))
        col.push(...(o.color?.get(v) ?? [1, 1, 1]))
        nv.set(0, 0, 0)
        for (const [k, w] of top[v]!) nv.addScaledVector(tmp.set(...o.vn[n]!).applyMatrix3(normalMoves[k]!), w)
        nor.push(...nv.normalize().toArray())
        const tv = top[v]!
        for (let j = 0; j < 4; j++) {
          si.push(tv[j]?.[0] ?? 0)
          sw.push(tv[j]?.[1] ?? 0)
        }
      }
      index.push(i)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    if (tris.some(([v]) => o.color?.has(v))) geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4))
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4))
    geo.setIndex(index)
    pieces.push({ key, geo })
  }

  // pieces laid on the rest pose's surfaces, rigid on a bone each
  if (after) {
    const tris: [V3, V3, V3][] = []
    for (const k of after.over) for (let i = 0, t = o.groups.get(k) ?? []; i + 2 < t.length; i += 3) tris.push([rest[t[i]![0]]!, rest[t[i + 1]![0]]!, rest[t[i + 2]![0]]!])
    const grid = new RayGrid(tris, 0.03)
    for (const p of after.build((q, d, maxT) => grid.cast(q, d, maxT))) {
      const n = (p.geo.attributes.position as THREE.BufferAttribute).count
      const bone = BONES.findIndex((b) => b.name === p.bone)
      p.geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2))
      p.geo.setAttribute('color', new THREE.Float32BufferAttribute(p.color.flat(), 3))
      p.geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4).map((_, i) => (i % 4 ? 0 : bone)), 4))
      p.geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Float32Array(n * 4).map((_, i) => (i % 4 ? 0 : 1)), 4))
      pieces.push({ key: p.key, geo: p.geo })
    }
  }

  // the bones where the lowered arms put them
  const bones: BoneDef[] = BONES.map((b, k) => {
    const p = new THREE.Vector3(...piv.get(b.name)!).applyMatrix4(moves[k]!)
    return { ...b, pivot: p.toArray() as V3 }
  })
  const pivot = new Map(bones.map((b) => [b.name, b.pivot]))
  // each hand's curl axis, as body.ts's handFrame: down the hand × out of the palm (toward the body)
  const curl = (s: number) => {
    const n = N(s)
    const e1 = norm(sub(pivot.get(`fingers${n}`)!, pivot.get(`hand${n}`)!))
    let e3: V3 = [0, 0, -s]
    const d = e3[0] * e1[0] + e3[1] * e1[1] + e3[2] * e1[2]
    e3 = norm([e3[0] - e1[0] * d, e3[1] - e1[1] * d, e3[2] - e1[2] * d])
    return norm(cross(e1, e3))
  }
  return { variant, pieces, fringes: [], bones, curl: { R: curl(1), L: curl(-1) } }
}
