// PROTOTYPE — throwaway look test (see ./index.ts): Mariposa's head option A, three variations of the human girl's
// head the user liked (A · Papel), after VP's Leafos: a stylised human child, not a doll ball. No headgear (the costume
// carries the butterfly). Each is one parameterised build:
//   - the face: one skin piece with human structure (a cranium and occiput, a lower face, cheekbones and child's cheek
//     fat, a jaw running to the chin, a soft brow, a real nose with a bridge, wings and nostrils, soft lips), eye
//     sockets carved with lids wrapped round the eyeballs (an almond opening), and ears that stand out, cupped;
//   - the eyes: eyeballs set in the sockets; the iris is painted on the ball and glances (uLook), the lids blink as
//     paint on the ball (uBlink): ./a.paint.ts;
//   - the hair: a cap grown from the skull, thinning to its hairline, tucked above and behind the ears, grooved in
//     locks that run from the parting to where the hair is gathered (the same meridians the paint's strands follow);
//     then, per variation, braids (lobed chains, the bow on the front), hanging locks, pigtails or a ponytail.
//   A1 · Leafos-kid: an oval face with a gently pointed chin, almond eyes, long straight hair down her back, a centre
//        parting and two thin braids brought forward over her shoulders.
//   A2 · Apple cheeks: a rounder face, full apple cheeks and a small chin, round open eyes, an open smile, a side
//        parting and two low pigtails behind the ears.
//   A3 · Heart face: wide cheekbones, a narrow chin, bigger eyes, a high ponytail tied with a bow.
// Node-safe (baked).
import * as THREE from 'three'
import { type Field, type Part, type V3, ellipsoid, fieldOf, hitSurface, smin, squashed, tube } from '../../../paper/sdf'
import { type Kit, NO_INFO, SIDES, add, cross, fieldWith, meshOf, norm, smax, sub, unionOf } from '../../../humano/body'
import { simplifyMesh } from '../../../paper/simplify'
import type { MariposaHead } from './index'

export type AKey = 'A1' | 'A2' | 'A3'

const scale3 = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const ss = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
/** thinned harder than Kit's own pass (grooved hair: the grooves are painted too) */
function lean(geo: THREE.BufferGeometry, error: number) {
  const out = simplifyMesh(geo, { error, weights: { normal: 1.5 } })
  if (out !== geo) geo.dispose()
  return out
}
function region(name: string, bc: V3, br: number, dist: (x: number, y: number, z: number) => number, k = 0): Part {
  return { name, k, bc, br, dist, info: NO_INFO }
}

// ── the skull (all three) ────────────────────────────────────────────────────────────────────────────────────────
/** the cranium's centre and radii (the hair is grown from it and the occiput) */
export const A_SKULL = { c: [-0.012, 1.598, 0] as V3, r: [0.182, 0.176, 0.16] as V3 }
const SKULL = (): Part[] => [ellipsoid('cranium', A_SKULL.c, A_SKULL.r, 0), ellipsoid('occiput', [-0.062, 1.535, 0], [0.13, 0.122, 0.132], 0.06)]

// ── the eyes ─────────────────────────────────────────────────────────────────────────────────────────────────────
/**
 * An eye: where it looks out of the face (y, z), the ball's radius, how far it sinks behind the face, and its opening,
 * in the ball's direction space (w toward the outer corner, u up, both as fractions of a unit direction): an almond
 * whose corners are at w = ±W, the upper lid's arc hu above the middle line and the lower's hl below it, the middle
 * line off + tilt·w (tilt > 0: the outer corner up)
 */
export interface EyeShape {
  y: number
  z: number
  r: number
  sink: number
  W: number
  hu: number
  hl: number
  tilt: number
  off: number
}
/** an eye placed (the right one; the left is its mirror in z): the ball's centre and its frame (F out, U up, W out to the side) */
export interface Eye extends EyeShape {
  c: V3
  F: V3
  U: V3
  Wd: V3
}
/** the opening's two edges at w (du of the upper lid, du of the lower) */
export const lidEdges = (e: EyeShape, w: number): [number, number] => {
  const b = 1 - (w / e.W) ** 2
  const m = e.off + e.tilt * w
  // (the upper lid's arc peaks toward the inner corner: a friendly, open eye)
  return [m + e.hu * b * (1 - 0.2 * (w / e.W)), m - e.hl * b]
}
/** < 0 inside the opening (direction space) */
function opening(e: EyeShape, w: number, u: number) {
  const [top, bot] = lidEdges(e, w)
  return Math.max(u - top, bot - u)
}

// ── a look: the numbers for one variation ────────────────────────────────────────────────────────────────────────
interface NoseShape {
  /** the tip's height, how far the tip stands out of the face, its radius; the bridge's radius */
  y: number
  out: number
  r: number
  bridge: number
}
interface MouthShape {
  y: number
  /** half-width */
  w: number
  /** how full the lips are (0…1) */
  full: number
}
interface HairShape {
  /** the cap's thickness, the hairline: forehead, temple, over the ear, nape */
  t: number
  front: number
  temple: number
  side: number
  nape: number
  /** the parting's z (0: centre); none for hair swept back to a ponytail */
  part: number | null
  /** where the strands gather (the right one; mirrored, unless on the middle plane) */
  pole: V3
  /** locks per half (grooves) */
  locks: number
  /** long hair falling from the back of the head (see hangPart) */
  hang?: Hang
}
/**
 * Long hair hanging down the back: a sheet round the back of the head, leaving the skull where it's widest (y = from),
 * falling straight to its ends (end at the sides, lower in the middle, each lock's tip lower than the grooves between),
 * covering `wedge` radians either side of the back, grooved in `locks` locks round the head
 */
export interface Hang {
  from: number
  end: number
  wedge: number
  locks: number
}
export interface Look {
  key: AKey
  name: string
  face: () => Part[]
  eye: EyeShape
  nose: NoseShape
  mouth: MouthShape
  ear: { y: number; h: number; w: number; flare: number }
  hair: HairShape
  /** the cheeks' blush centre (right side) */
  cheek: V3
}

/** a face's masses: the lower face, cheekbones, the child's cheeks, the jaw's round below them, the chin, the soft brow */
interface FaceMasses {
  /** the face's radii (round the middle of the face) */
  face: V3
  /** cheekbones: centre (right), radii */
  bone: [V3, V3] | null
  /** the full cheeks: centre (right), radii */
  cheek: [V3, V3]
  /** the lower face round the mouth and jaw: centre, radii */
  lower: [V3, V3]
  chin: [V3, V3]
}
function masses(m: FaceMasses): () => Part[] {
  const R = (c: V3, s: number): V3 => [c[0], c[1], s * c[2]]
  return () => [
    ...SKULL(),
    ellipsoid('face', [0.05, 1.5, 0], m.face, 0.07),
    ...(m.bone ? SIDES.map((s) => ellipsoid('cheekbone', R(m.bone![0], s), m.bone![1], 0.05)) : []),
    ellipsoid('lower', m.lower[0], m.lower[1], 0.06),
    ...SIDES.map((s) => ellipsoid('cheek', R(m.cheek[0], s), m.cheek[1], 0.06)),
    ellipsoid('chin', m.chin[0], m.chin[1], 0.04),
    // a child's forward mouth, the throat under the jaw
    ellipsoid('muzzle', [0.112, 1.44, 0], [0.042, 0.034, 0.046], 0.05),
    ellipsoid('throat', [0.0, 1.4, 0], [0.066, 0.058, 0.066], 0.05),
    ...SIDES.map((s) => ellipsoid('brow', [0.132, 1.588, s * 0.062], [0.03, 0.018, 0.05], 0.05)),
  ]
}

const LOOKS: Record<AKey, Look> = {
  A1: {
    key: 'A1',
    name: 'A1 · Leafos-kid, braids',
    face: masses({
      face: [0.13, 0.13, 0.112],
      bone: [
        [0.106, 1.51, 0.088],
        [0.04, 0.028, 0.04],
      ],
      cheek: [
        [0.098, 1.466, 0.084],
        [0.046, 0.042, 0.042],
      ],
      lower: [
        [0.075, 1.43, 0],
        [0.085, 0.062, 0.084],
      ],
      chin: [
        [0.136, 1.386, 0],
        [0.024, 0.024, 0.026],
      ],
    }),
    eye: { y: 1.534, z: 0.064, r: 0.046, sink: 0.0015, W: 0.72, hu: 0.48, hl: 0.32, tilt: 0.05, off: 0.03 },
    nose: { y: 1.484, out: 0.019, r: 0.0132, bridge: 0.0065 },
    mouth: { y: 1.432, w: 0.026, full: 1 },
    ear: { y: 1.502, h: 0.08, w: 0.05, flare: 0.36 },
    hair: { t: 0.026, front: 1.672, temple: 1.61, side: 1.578, nape: 1.4, part: 0, pole: [-0.13, 1.32, 0.1], locks: 6, hang: { from: 1.56, end: 1.3, wedge: 1.3, locks: 26 } },
    cheek: [0.125, 1.472, 0.086],
  },
  A2: {
    key: 'A2',
    name: 'A2 · Apple cheeks, pigtails',
    face: masses({
      face: [0.13, 0.13, 0.12],
      bone: null,
      cheek: [
        [0.11, 1.464, 0.086],
        [0.056, 0.05, 0.05],
      ],
      lower: [
        [0.075, 1.43, 0],
        [0.088, 0.064, 0.09],
      ],
      chin: [
        [0.13, 1.39, 0],
        [0.027, 0.024, 0.032],
      ],
    }),
    eye: { y: 1.536, z: 0.066, r: 0.046, sink: 0.0015, W: 0.7, hu: 0.52, hl: 0.4, tilt: 0.0, off: 0.03 },
    nose: { y: 1.486, out: 0.017, r: 0.015, bridge: 0.006 },
    mouth: { y: 1.434, w: 0.026, full: 0.8 },
    ear: { y: 1.5, h: 0.076, w: 0.05, flare: 0.4 },
    hair: { t: 0.026, front: 1.668, temple: 1.61, side: 1.578, nape: 1.4, part: 0.045, pole: [-0.1, 1.53, 0.14], locks: 6 },
    cheek: [0.135, 1.466, 0.09],
  },
  A3: {
    key: 'A3',
    name: 'A3 · Heart face, ponytail',
    face: masses({
      face: [0.13, 0.128, 0.108],
      bone: [
        [0.1, 1.514, 0.096],
        [0.046, 0.032, 0.046],
      ],
      cheek: [
        [0.1, 1.47, 0.08],
        [0.04, 0.038, 0.04],
      ],
      lower: [
        [0.075, 1.432, 0],
        [0.082, 0.06, 0.076],
      ],
      chin: [
        [0.135, 1.386, 0],
        [0.022, 0.024, 0.022],
      ],
    }),
    eye: { y: 1.537, z: 0.068, r: 0.05, sink: 0.0015, W: 0.72, hu: 0.5, hl: 0.36, tilt: 0.04, off: 0.03 },
    nose: { y: 1.488, out: 0.017, r: 0.0122, bridge: 0.006 },
    mouth: { y: 1.432, w: 0.023, full: 0.85 },
    ear: { y: 1.502, h: 0.078, w: 0.05, flare: 0.38 },
    hair: { t: 0.026, front: 1.676, temple: 1.61, side: 1.578, nape: 1.41, part: null, pole: [-0.15, 1.73, 0], locks: 9 },
    cheek: [0.125, 1.476, 0.088],
  },
}

// ── the face ─────────────────────────────────────────────────────────────────────────────────────────────────────
/** everything the paint needs about a look, measured on its face */
export interface Placed {
  look: Look
  eye: Eye
  /** the nose tip's centre, the mouth's front point, the ear's centre (right) */
  tip: V3
  mouthAt: V3
  earC: V3
  /** the ear's outward axis (right) */
  earN: V3
}

function place(look: Look): Placed {
  const base = fieldOf(look.face())
  const front = (y: number, z: number) => hitSurface(base, [0.6, y, z], [-1, 0, 0])
  const e = look.eye
  const { p, n } = front(e.y, e.z)
  // (the eye looks a little more forward than the face turns there)
  const F = norm([n[0] + 0.5, n[1] * 0.3, n[2]])
  const c = add(p, F, -(e.r + e.sink))
  const U = norm(sub([0, 1, 0], scale3(F, F[1])))
  const Wd = norm(cross(F, U))
  const tp = front(look.nose.y, 0).p
  const tip: V3 = [tp[0] + look.nose.out - look.nose.r, look.nose.y, 0]
  const mouthAt = front(look.mouth.y, 0).p
  const side = hitSurface(base, [0.0, look.ear.y, 0.6], [0, 0, -1]).p
  const earN = norm([look.ear.flare * 0.8, 0.05, 1])
  const earC: V3 = [side[0] - 0.006, look.ear.y, side[2] + 0.006]
  return { look, eye: { ...e, c, F, U, Wd }, tip, mouthAt, earC, earN }
}

export const A_PLACED: Record<AKey, Placed> = { A1: place(LOOKS.A1), A2: place(LOOKS.A2), A3: place(LOOKS.A3) }

const mirror = (v: V3, s: number): V3 => [v[0], v[1], v[2] * s]

/** the nose: a bridge from between the eyes to the tip, the tip's ball, the wings; the nostrils (holes) */
function noseParts(P: Placed): { parts: Part[]; holes: Part[] } {
  const { nose, eye } = P.look
  const base = fieldOf(P.look.face())
  const rootP = hitSurface(base, [0.6, eye.y + 0.03, 0], [-1, 0, 0]).p
  const root: V3 = [rootP[0] - 0.012, eye.y + 0.03, 0]
  const t = P.tip
  const r = nose.r
  const parts: Part[] = [
    tube('bridge', [root, [t[0] - 0.005, t[1] + 0.008, 0]], [nose.bridge, nose.bridge * 1.3], 0.04),
    ellipsoid('tip', t, [r, r * 0.92, r * 1.05], 0.02),
    ...SIDES.map((s) => ellipsoid('wing', [t[0] - r * 0.75, t[1] - r * 0.4, s * r * 0.95], [r * 0.72, r * 0.62, r * 0.62], 0.014)),
  ]
  const holes = SIDES.map((s) => ellipsoid('nostril', [t[0] - r * 0.45, t[1] - r * 0.92, s * r * 0.5], [r * 0.32, r * 0.16, r * 0.24], 0))
  return { parts, holes }
}

/** soft lips standing a little out of the face (their colour is paint) */
function lipParts(P: Placed): Part[] {
  const { mouth } = P.look
  const m = P.mouthAt
  const f = mouth.full
  return [
    ellipsoid('upperLip', [m[0] - 0.0095, mouth.y + 0.0065, 0], [0.011, 0.0075, mouth.w * 0.85], 0.012 * f + 0.004),
    ellipsoid('lowerLip', [m[0] - 0.011, mouth.y - 0.009, 0], [0.011, 0.008 * (0.7 + 0.3 * f), mouth.w * 0.7], 0.012 * f + 0.004),
  ]
}

/** the ears: a cupped flap standing out from the side of the head, a rim, the lobe; the bowl carved (holes) */
function earParts(P: Placed): { parts: Part[]; holes: Part[] } {
  const { ear } = P.look
  const parts: Part[] = []
  const holes: Part[] = []
  for (const s of SIDES) {
    const c = mirror(P.earC, s)
    const n = mirror(P.earN, s)
    // the flap's own axes: up (leaning back a little), across (toward the face)
    const up = norm(sub([0.18, 1, 0], scale3(n, dot([0.18, 1, 0], n))))
    const fwd = norm(cross(up, n))
    const flap = ellipsoid('ear', add(c, n, ear.w * 0.3), [ear.w / 2, ear.h / 2, 0.02], 0.014, [fwd, up, n])
    parts.push(squashed(flap, add(c, n, ear.w * 0.3), n, 0.62, { lateral: fwd, amount: 9 }))
    parts.push(ellipsoid('lobe', add(add(c, up, -ear.h * 0.34), n, ear.w * 0.3), [ear.w * 0.26, ear.h * 0.17, 0.01], 0.012, [fwd, up, n]))
    // the bowl, off-centre toward the face and down, and the groove under the rim
    holes.push(ellipsoid('concha', add(add(add(c, n, ear.w * 0.3 + 0.012), fwd, ear.w * 0.07), up, -ear.h * 0.06), [ear.w * 0.26, ear.h * 0.3, 0.008], 0, [fwd, up, n]))
  }
  return { parts, holes }
}

/** the whole face: skull, face, nose, lips and ears blended; the nostrils and the ears' bowls carved; the eye sockets
 * opened and the lids wrapped round the balls */
/** the eye socket's bowl: how far out from the ball it's carved, and how softly */
const SOCKET = { r: 0.004, k: 0.012 }

function facePart(P: Placed): Part {
  const nose = noseParts(P)
  const ears = earParts(P)
  const all = [...P.look.face(), ...nose.parts, ...lipParts(P)]
  const u = unionOf('face', [...all, ...ears.parts])
  const f0: Field = fieldWith([unionOf('head', all), ...ears.parts.map((p) => ({ ...p, k: 0.012 }))], [...nose.holes, ...ears.holes], 0.005)
  const E = P.eye
  const eyes = SIDES.map((s) => ({ c: mirror(E.c, s), F: mirror(E.F, s), U: mirror(E.U, s), W: mirror(E.Wd, s) }))
  const r = E.r
  return {
    ...u,
    k: 0,
    dist(x, y, z) {
      let d = f0(x, y, z)
      for (const e of eyes) {
        const q: V3 = [x - e.c[0], y - e.c[1], z - e.c[2]]
        const L = Math.hypot(q[0], q[1], q[2]) || 1e-6
        if (L > r + 0.07) continue
        const dw = dot(q, e.W) / L
        const du = dot(q, e.U) / L
        const df = dot(q, e.F) / L
        const o = opening(E, dw, du) * L * 0.8
        // the socket: a soft bowl round the ball (in front only), then the opening cut through to the outside, near the ball
        d = smax(d, -Math.max(L - (r + SOCKET.r), -(df + 0.2) * L), SOCKET.k)
        d = smax(d, -Math.max(o, r - 0.004 - L, (0.1 - df) * L, L - (r + 0.022)), 0.004)
        // the lids: a shell round the ball, outside the opening
        const lid = Math.max(Math.abs(L - (r + 0.002)) - 0.004, -o, (0.05 - df) * L)
        d = smin(d, lid, 0.01)
      }
      return d
    },
  }
}

// ── the hair ─────────────────────────────────────────────────────────────────────────────────────────────────────
/** the hairline's height at a point of the head (by the azimuth round the skull: forehead, temple, over the ear, nape) */
export function hairlineY(h: HairShape, x: number, z: number) {
  const dx = x - A_SKULL.c[0]
  const f = dx / (Math.hypot(dx, z) + 1e-6)
  return h.nape + (h.side - h.nape) * ss(-0.5, -0.2, f) + (h.temple - h.side) * ss(0.36, 0.56, f) + (h.front - h.temple) * ss(0.5, 0.97, f)
}

/** a pole's frame: the axis from the skull's centre toward it and two axes across */
export function poleFrame(pole: V3) {
  const A = norm(sub(pole, A_SKULL.c))
  const e1 = norm(cross(A, Math.abs(A[0]) < 0.9 ? [1, 0, 0] : [0, 0, 1]))
  const e2 = cross(A, e1)
  return { A, e1, e2 }
}

/** the lock grooves: 1 on a lock's crest … 0 in the groove, by the meridian round the pole of the point's side */
function lockCrest(h: HairShape, x: number, y: number, z: number) {
  const s = h.part === null ? 1 : z >= h.part ? 1 : -1
  const pole = h.part === null ? h.pole : mirror(h.pole, s)
  const { e1, e2 } = poleFrame(pole)
  const q: V3 = [x - A_SKULL.c[0], y - A_SKULL.c[1], z - A_SKULL.c[2]]
  const phi = Math.atan2(dot(q, e2), dot(q, e1))
  return Math.sqrt(Math.abs(Math.cos((phi * h.locks) / 2)))
}

function capPart(h: HairShape): { part: Part; bumps: (x: number, y: number, z: number) => number } {
  const skull = unionOf('skull', SKULL())
  const part = region(
    'cap',
    skull.bc,
    skull.br + h.t + 0.01,
    (x, y, z) => {
      const H = hairlineY(h, x, z) - 0.012 * lockCrest(h, x, y, z)
      // thinning to nothing at the hairline, fullest over the crown
      const t = h.t * (0.04 + 0.96 * ss(0, 0.07, y - H)) * (1 + 0.25 * ss(1.6, 1.74, y))
      return Math.max(skull.dist(x, y, z) - t, H - y)
    },
  )
  const bumps = (x: number, y: number, z: number) => {
    const H = hairlineY(h, x, z)
    const fade = ss(0, 0.03, y - H)
    // the parting: a fine line from the forehead back over the crown
    const partLine = h.part === null ? 0 : 0.004 * Math.max(0, 1 - Math.abs(z - h.part) / 0.005) * ss(-0.1, -0.02, x) * ss(1.62, 1.7, y)
    return 0.007 * (1 - lockCrest(h, x, y, z)) * fade + partLine
  }
  return { part, bumps }
}

/** the hanging sheet's section: an ellipse round (cx, z = 0) through the skull where the hair leaves it */
export function hangFrame(h: HairShape, g: Hang) {
  const skull = fieldOf(SKULL())
  const cx = A_SKULL.c[0] - 0.02
  const ax = cx - hitSurface(skull, [-0.5, g.from, 0], [1, 0, 0]).p[0] + h.t * 0.45
  const az = hitSurface(skull, [cx, g.from, 0.5], [0, 0, -1]).p[2] + h.t * 0.45
  return { cx, ax, az }
}
/** the sheet's lock crest (1 on a lock … 0 in a groove) and its angle from the back */
function hangCrest(g: Hang, cx: number, x: number, z: number) {
  const ang = Math.atan2(z, -(x - cx))
  return { ang, crest: Math.sqrt(Math.abs(Math.cos((ang * g.locks) / 2))) }
}
function hangPart(h: HairShape, g: Hang): { part: Part; bumps: (x: number, y: number, z: number) => number } {
  const { cx, ax, az } = hangFrame(h, g)
  const m = Math.min(ax, az)
  const part = region(
    'hang',
    [cx, (g.from + g.end) / 2, 0],
    Math.hypot(Math.max(ax, az) + 0.04, (g.from - g.end) / 2 + 0.06),
    (x, y, z) => {
      // falling from where the skull is widest, spreading a little toward the ends
      const fall = Math.max(0, Math.min(1, (g.from - y) / (g.from - g.end)))
      const grow = 1 + 0.12 * fall * fall
      const e = (Math.hypot((x - cx) / (ax * grow), z / (az * grow)) - 1) * m
      const { ang, crest } = hangCrest(g, cx, x, z)
      // the ends: a soft V, each lock's tip lower than the grooves between them
      const yEnd = g.end - 0.03 * Math.cos(ang) - 0.03 * crest
      const thick = h.t * 0.55 * (0.25 + 0.75 * ss(yEnd - 0.004, yEnd + 0.08, y))
      let d = Math.abs(e) - thick
      d = smax(d, y - g.from - 0.03, 0.02)
      d = smax(d, yEnd - y, 0.006)
      // the sides round off toward the ends
      const wedge = g.wedge - 0.3 * ss(0.5, 1, fall)
      d = smax(d, (Math.abs(ang) - wedge) * az, 0.015)
      return d
    },
    0.025,
  )
  const bumps = (x: number, y: number, z: number) => (0.005 + 0.004 * ss(g.from - 0.1, g.end, y)) * (1 - hangCrest(g, cx, x, z).crest)
  return { part, bumps }
}

/** a lock of hair: a flattened tapering tube along pts (flattened across `flat`, the direction out of the head) */
function lock(pts: V3[], radii: number[], flat: V3, k = 0.01): Part {
  const mid = pts[Math.floor(pts.length / 2)]!
  return squashed(tube('lock', pts, radii, k), mid, flat, 0.6)
}

/** a braid along a path: lobes crossing left and right, tapering, tied ~0.03 from its end, a small tuft below the tie */
function braid(path: V3[], r0: number, front: V3): { hair: Part[]; tie: V3; dir: V3 } {
  const curve = new THREE.CatmullRomCurve3(path.map((p) => new THREE.Vector3(...p)))
  const len = curve.getLength()
  const tieAt = len - 0.035
  const n = Math.floor(tieAt / (r0 * 1.15))
  const hair: Part[] = []
  for (let i = 0; i <= n; i++) {
    const u = (i / n) * (tieAt / len)
    const p = curve.getPointAt(u)
    const t = curve.getTangentAt(u)
    const T: V3 = [t.x, t.y, t.z]
    const side = norm(cross(T, front))
    const f = norm(cross(side, T))
    const w = i % 2 === 0 ? 1 : -1
    const r = r0 * (1 - 0.35 * (i / n))
    // a lobe leaning across the braid, alternately left and right
    const ax = norm(add(T, side, w * 0.8))
    const c = add([p.x, p.y, p.z], side, w * r * 0.36)
    hair.push(ellipsoid('lobe', c, [r * 1.3, r * 0.8, r * 0.8], 0.005, [ax, norm(cross(f, ax)), f]))
  }
  const pt = curve.getPointAt(tieAt / len)
  const tt = curve.getTangentAt(tieAt / len)
  const tie: V3 = [pt.x, pt.y, pt.z]
  const dir: V3 = norm([tt.x, tt.y, tt.z])
  // the tuft: a few short locks fanning from the tie
  for (const [a, b] of [
    [0, 0],
    [1, 0.3],
    [-1, 0.2],
    [0.3, -1],
  ] as [number, number][]) {
    const side = norm(cross(dir, front))
    const spread = add(scale3(side, a * 0.006), front, b * 0.005)
    hair.push(tube('tuft', [tie, add(add(tie, dir, 0.022), spread, 1), add(add(tie, dir, 0.042), spread, 2)], [r0 * 0.55, r0 * 0.5, 0.002], 0.006))
  }
  return { hair, tie, dir }
}

/** a ribbon bow tied round the hair at `at` (the hair running along `dir`), its knot and loops on the `front` side */
function bow(at: V3, dir: V3, front: V3, size: number, bandR: number): Part[] {
  const out: Part[] = []
  out.push(tube('band', [add(at, dir, -0.008 * size), add(at, dir, 0.008 * size)], [bandR, bandR], 0))
  const f = norm(sub(front, scale3(dir, dot(front, dir))))
  const across = norm(cross(dir, f))
  const K = add(at, f, bandR + 0.006 * size)
  out.push(ellipsoid('knot', K, [0.012 * size, 0.012 * size, 0.012 * size], 0.005))
  for (const w of [1, -1]) {
    const d = norm(add(scale3(across, w), dir, -0.25))
    const c = add(K, d, 0.024 * size)
    const loop = tube('loop', [K, add(K, d, 0.03 * size), add(K, d, 0.044 * size)], [0.007 * size, 0.022 * size, 0.018 * size], 0.01)
    out.push(squashed(loop, c, f, 0.42, { lateral: norm(cross(f, d)), amount: 4 }))
  }
  for (const w of [1, -1]) {
    const d = norm(add(dir, across, w * 0.45))
    out.push(tube('tail', [K, add(K, d, 0.03 * size), add(add(K, d, 0.052 * size), f, 0.004)], [0.009 * size, 0.008 * size, 0.007 * size], 0.005))
  }
  return out
}

/** a point on the skull's hair surface, from outside along azimuth `deg` (0 = the front, + toward the right) at height y */
function onCap(h: HairShape, y: number, deg: number, out = 0): { p: V3; n: V3 } {
  const skull = fieldOf(SKULL())
  const a = (deg * Math.PI) / 180
  const dir: V3 = [-Math.cos(a), 0, -Math.sin(a)]
  const hit = hitSurface((x, yy, z) => skull(x, yy, z) - h.t, [A_SKULL.c[0] + 0.5 * Math.cos(a), y, 0.5 * Math.sin(a)], dir, 0.6)
  return { p: add(hit.p, hit.n, out), n: hit.n }
}

/** A1: two braids from behind the ears over her shoulders (the long hair down her back is the cap's: see hangPart) */
function hairA1(K: Kit, h: HairShape) {
  const braids: Part[] = []
  const bows: Part[] = []
  for (const s of SIDES) {
    const root = onCap(h, 1.49, s * 104, -0.012).p
    const path: V3[] = [root, [-0.045, 1.4, s * 0.168], [-0.005, 1.315, s * 0.185], [0.07, 1.268, s * 0.168], [0.13, 1.2, s * 0.14], [0.158, 1.12, s * 0.122], [0.166, 1.04, s * 0.116]]
    const b = braid(path, 0.023, [1, 0.1, s * 0.3])
    braids.push(...b.hair)
    bows.push(...bow(b.tie, b.dir, [1, 0.15, s * 0.25], 0.8, 0.013))
  }
  K.add('aBraid', lean(meshOf(braids, { h: 0.0038 }), 0.0055), ['head', 'neck', 'chest'])
  K.add('aRibbon', lean(meshOf(bows, { h: 0.0032 }), 0.003), ['chest'])
}

/** A2: two low pigtails behind the ears, short, the ends flicking out; a bow on each (on its front) */
function hairA2(K: Kit, h: HairShape) {
  const hair: Part[] = []
  const bows: Part[] = []
  for (const s of SIDES) {
    const { p: T, n } = onCap(h, 1.535, s * 138, -0.004)
    const D = norm([-0.3, -0.62, s * 0.78])
    const e1 = norm(cross(D, [1, 0, 0]))
    const e2 = norm(cross(D, e1))
    hair.push(ellipsoid('puff', add(T, n, 0.012), [0.034, 0.034, 0.034], 0))
    const spec: [number, number, number][] = [
      [0, 0, 0.18],
      [1, 0.5, 0.16],
      [-0.9, 0.6, 0.17],
      [0.2, -1, 0.15],
      [-0.4, -0.3, 0.175],
      [0.7, -0.6, 0.15],
    ]
    for (const [a, b, len] of spec) {
      const spread = add(scale3(e1, a * 0.02), e2, b * 0.02)
      const pts: V3[] = []
      for (let i = 0; i <= 4; i++) {
        const t = i / 4
        let p = add(add(T, n, 0.018), D, len * t)
        p = add(p, spread, 0.4 + 1.1 * t)
        // the ends flick out and forward
        p = add(p, [0.01 * t * t, 0.02 * t * t * t, s * 0.018 * t * t], 1)
        pts.push(p)
      }
      hair.push(tube('lock', pts, [0.028, 0.028, 0.024, 0.015, 0.003], 0.014))
    }
    const tieAt = add(add(T, n, 0.018), D, 0.008)
    bows.push(...bow(tieAt, D, [0.75, 0.35, s * 0.55], 0.95, 0.03))
  }
  K.add('aLock', meshOf(hair, { h: 0.0042 }), ['head', 'neck'])
  K.add('aRibbon', lean(meshOf(bows, { h: 0.0032 }), 0.003), ['head'])
}

/** A3: a high ponytail at the back of the crown, arcing back and falling in locks, a bow on the tie facing forward */
function hairA3(K: Kit, h: HairShape) {
  const { p: T, n } = onCap(h, 1.715, 180, -0.004)
  const hair: Part[] = [ellipsoid('puff', add(T, n, 0.01), [0.032, 0.03, 0.034], 0)]
  const D = norm([-0.75, 0.55, 0])
  // locks fanning out of the tie (a across, b up/down in the fall, len), rising back a little, then falling in a
  // cascade that spreads toward the ends, the tips flicking apart
  const spec: [number, number, number][] = [
    [0, 0, 1],
    [1, 0.3, 0.9],
    [-1, 0.3, 0.93],
    [0.55, -0.8, 0.82],
    [-0.55, -0.8, 0.86],
    [0.1, 1, 0.95],
    [0.9, -0.5, 0.78],
    [-0.9, -0.4, 0.8],
  ]
  const base: [number, number][] = [
    [0, 0],
    [-0.035, 0.018],
    [-0.066, 0.004],
    [-0.084, -0.038],
    [-0.09, -0.1],
    [-0.086, -0.17],
    [-0.074, -0.235],
  ]
  const O = add(T, n, 0.016)
  for (const [a, b, len] of spec) {
    const pts = base.map(([bx, by], i): V3 => {
      const t = i / (base.length - 1)
      return add(O, [bx - b * 0.014 * t * t, by * len, a * 0.02 * t * (0.6 + t)], 1)
    })
    const radii = pts.map((_, i) => {
      const t = i / (pts.length - 1)
      return 0.027 * (1 - t) ** 0.7 + 0.003
    })
    hair.push(tube('lock', pts, radii, 0.012))
  }
  K.add('aLock', meshOf(hair, { h: 0.0045 }), ['head'])
  K.add('aRibbon', meshOf(bow(add(T, n, 0.018), D, [0.7, 0.7, 0], 1.25, 0.034), { h: 0.0032 }), ['head'])
}

// ── the build ────────────────────────────────────────────────────────────────────────────────────────────────────
function build(K: Kit, P: Placed) {
  K.rigid('aFace', meshOf([facePart(P)], { h: 0.0036 }))
  for (const s of SIDES) {
    const ball = new THREE.SphereGeometry(P.eye.r, 22, 14)
    const c = mirror(P.eye.c, s)
    ball.translate(c[0], c[1], c[2])
    K.rigid('aEye', ball)
  }
  const h = P.look.hair
  const cap = capPart(h)
  if (h.hang) {
    // the cap and the long hair falling from it as one piece, riding the head at the top, the neck and chest below
    const g = h.hang
    const hang = hangPart(h, g)
    const { cx } = hangFrame(h, g)
    const bumps = (x: number, y: number, z: number) => {
      const { ang } = hangCrest(g, cx, x, z)
      const w = ss(g.from - 0.05, g.from + 0.01, y) + ss(g.wedge + 0.05, g.wedge + 0.3, Math.abs(ang))
      const k = Math.min(1, w)
      return cap.bumps(x, y, z) * k + hang.bumps(x, y, z) * (1 - k)
    }
    K.add('aHair', lean(meshOf([cap.part, hang.part], { h: 0.0048, bumps }), 0.0068), ['head', 'neck', 'chest'])
  } else K.rigid('aHair', lean(meshOf([cap.part], { h: 0.0048, bumps: cap.bumps }), 0.0065))
  if (P.look.key === 'A1') hairA1(K, h)
  else if (P.look.key === 'A2') hairA2(K, h)
  else hairA3(K, h)
}

const head = (key: AKey): MariposaHead => ({ name: LOOKS[key].name, build: (K) => build(K, A_PLACED[key]) })

/** the three variations of head A */
export const A_HEADS: Record<AKey, MariposaHead> = { A1: head('A1'), A2: head('A2'), A3: head('A3') }
