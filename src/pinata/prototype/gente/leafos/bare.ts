// PROTOTYPE — throwaway look test (see ./leafos.ts): Leafos bare, a study of her proportions and skin with no mask or
// clothes. The game's model has no body under those (they are its surface), so she is rebuilt round the parts of her
// that show: her own lower face (chin, jaw, cheeks, lips) and her own lower legs and feet, from the game's mesh
// (./leafos.ts real), joined to a built body and head in ONE smooth union meshed once, so no seam shows where hers end.
// It hangs on her skeleton as measured off the game's mesh (./frame.ts J), so it moves as the dressed one does.
// Settled over seven rounds of the user's review (the rounds themselves were dropped; docs/pinata-humans.md has the
// lessons): a narrow-waisted body with big hands; a small round skull, trimmed at the sides to the face's circle, no
// ears; a smooth muzzle under a small nose; big eyes sunk in a flat face (one plate across both, lids over the front
// half of the ball, blended in); her flat skin #ffe4c0 and her lips, coloured by vertex; brows as pieces of their own
// laid on the forehead. Node-safe: baked on the dev server (see ../../paper/bake.ts).
import * as THREE from 'three'
import { SIMPLIFY, cut, fieldWith, smax, vnoise } from '../../humano/body'
import { type Part, type V3, ellipsoid, hitSurface, smin, surfaceNets, tube } from '../../paper/sdf'
import { simplifyMesh } from '../../paper/simplify'
import { E, J, K, type Obj, S, T, append, mirror } from './frame'
import type { Real } from './leafos'
import { RayGrid } from './meshField'
import { LIP, SKIN } from './lips'

// Everything below is in the OBJ's units (her right at −x, y up, z forward), made kit units by K and S.

/** a tube through several points */
const Tn = (name: string, pts: V3[], r: number[], k: number): Part =>
  tube(
    name,
    pts.map((p) => K(...p)),
    r.map((x) => x * S),
    k * S,
  )
/** both sides' copies of what `f` builds for one: s = +1 her left (+x), −1 her right */
const both = <P>(f: (s: number) => P): P[] => [f(1), f(-1)]
/** a side's copy of a point on her right (x < 0) */
const at = (p: readonly number[], s: number): V3 => [-s * p[0]!, p[1]!, p[2]!]
const clamp01 = (x: number) => Math.max(0, Math.min(1, x))
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/** the skull (a small round head), its centre and radii */
const SKULL: V3 = [0, 40.3, 0.5]
const SKULL_R: V3 = [4.4, 4.7, 4.7]
/**
 * The eyes: radius, half their spacing, height; how much of the ball the lower lid covers (0 … 0.5) and its rise toward
 * the outer corner (it left a notch of bare eyeball there); how far the ball sinks behind the face (in radii). The upper
 * lid, the iris and the aim are the finish's (Finish).
 */
const EYE = { r: 1.25, spacing: 2.05, y: 39.2, lower: 0.22, lowerRise: 0.36, sink: 0.65 }
/** the brows: half-length, rise above the eye's top, half-thickness (their arch and width are the finish's) */
const BROW = { w: 1.5, lift: 0.45, thick: 0.06 }
/** the face's circle seen from the front (the user drew it): crown at y 45, this radius */
const CIRCLE = 4.2

/**
 * How she's finished: the plain study, or (pretty: the user, on the clothed one, "she doesn't look pretty") a face
 * polished for looks, and which hair.
 */
export interface Look {
  pretty: boolean
  /** null: bald (the study) · bob: the first dressing · soft: a softer bob · swept: side-swept bangs and face-framing
   * locks · back: pulled back off the face */
  hair: 'bob' | 'soft' | 'swept' | 'back' | null
  /**
   * How her legs meet her feet (default hem):
   *   hem     her real lower legs from the trousers' hem (y 5.5) down, joined to a built shin (a faint ring showed there)
   *   smooth  the same, the join blended wider and smoothed
   *   ankle   built legs down to the ankle, only her real feet below it (y 2.6)
   *   chunky  as ankle, a fuller calf and ankle (the game's cartoon build: big ends)
   */
  legs?: LegsKind
}
export type LegsKind = 'hem' | 'smooth' | 'ankle' | 'chunky'
/** per legs kind: where her real mesh starts (OBJ y), the built shin's end and its radii, the calf's radii, the blend */
const LEGS: Record<LegsKind, { cut: number; shinEnd: number; shinR: [number, number]; calf: V3; k: number; smooth: number }> = {
  hem: { cut: 5.5, shinEnd: 4.3, shinR: [0.95, 0.72], calf: [0.87, 2.2, 1.28], k: 0.4, smooth: 0 },
  smooth: { cut: 5.5, shinEnd: 4.0, shinR: [0.95, 0.7], calf: [0.87, 2.2, 1.28], k: 0.8, smooth: 6 },
  ankle: { cut: 2.6, shinEnd: 1.9, shinR: [0.95, 0.56], calf: [0.87, 2.4, 1.28], k: 0.6, smooth: 5 },
  chunky: { cut: 2.6, shinEnd: 1.9, shinR: [1.05, 0.68], calf: [1.0, 2.5, 1.45], k: 0.7, smooth: 5 },
}


/**
 * The face's finish. Plain: as the study settled. Pretty: the eyes aimed ahead (turned out, they drifted apart), the
 * irises bigger (less white), the upper lids lighter and lifted toward the outer corner (heavy, they looked sleepy), a
 * fuller lash line with a flick; finer, higher-arched brows; the mouth closed (parted, it hung slack); the jaw slimmed
 * toward the chin, the cheeks smoothed harder and warmed with a blush.
 */
interface Finish {
  lid: number
  tilt: number
  iris: number
  /** how far each eye's front turns outward (< 0 inward) */
  aim: number
  lash: { base: number; swell: number; flick: number }
  brow: { width: number; arch: number }
  blush: number
  closedMouth: boolean
  faceRelax: number
  /** balls: eyeballs in sockets under lids · painted: anime eyes painted on the skin (./paint.ts; the user: the balls
   * didn't convince) */
  eyes: 'balls' | 'painted'
  /** real: her lower face from the game's mesh, the skull and eye plate built round it · heart: one smooth heart-shaped
   * face, only her lips kept (the user: the bumps near the cheekbones didn't convince) */
  face: 'real' | 'heart'
  /** real: her lips (with her real face) · painted: an anime mouth painted on the skin like the eyes (./paint.ts; the
   * user, on three built mouths: none convinced, "apply the same tricks we used for the eyes") */
  mouth: 'real' | 'painted'
}
const PLAIN: Finish = {
  lid: 0.28,
  tilt: -0.04,
  iris: 0.6,
  aim: 0.12,
  lash: { base: 0.02, swell: 0.04, flick: 0 },
  brow: { width: 0.17, arch: 0.35 },
  blush: 0,
  closedMouth: false,
  faceRelax: 4,
  eyes: 'balls',
  face: 'real',
  mouth: 'real',
}
const PRETTY: Finish = {
  lid: 0.2,
  tilt: 0.1,
  iris: 0.74,
  aim: -0.04,
  lash: { base: 0.03, swell: 0.075, flick: 0.4 },
  brow: { width: 0.13, arch: 0.5 },
  blush: 0.38,
  closedMouth: true,
  faceRelax: 8,
  eyes: 'painted',
  face: 'heart',
  mouth: 'painted',
}
/** the jaw slimmed toward the chin by the pretty finish (./leafos.ts real) */
export const PRETTY_TAPER = 0.08

/**
 * Another character on this body (the pretty finish, her real feet): her own skin, brows, hair and clothes in place of
 * Leafos's (../frida). The hands are built (no gloves), and the clothes are built round the body's field.
 */
export interface Char {
  skin: string
  blush: string
  /** the brows' half-width and arch (OBJ units), and how wide a bridge joins them over the nose (0: apart; × width) */
  brow: { width: number; arch: number; join: number }
  /** her hair, meshed (kit units, T-pose) and coloured by vertex */
  hair: () => { geo: THREE.BufferGeometry; color: V3[] }
  /**
   * What she wears, built round the body's field `f` (kit units, T-pose): each piece's key, its mesh, per vertex a
   * colour (or any data its material reads) and a uv; `covers`: cloth the skin under it is taken away for (see uncovered)
   */
  garments: (f: (x: number, y: number, z: number) => number) => { key: string; geo: THREE.BufferGeometry; color: V3[]; uv?: [number, number][]; covers: boolean }[]
  /** the face's shape (default F3's heart) */
  face?: FaceShape
  /** skin never seen, too far under the clothes for `uncovered` to find (the legs inside a long skirt; OBJ units) */
  hides?: (ox: number, oy: number, oz: number) => boolean
}

/** `geo` without the triangles whose corners are all hidden */
function without(geo: THREE.BufferGeometry, hides: (ox: number, oy: number, oz: number) => boolean): THREE.BufferGeometry {
  const pos = geo.attributes.position as THREE.BufferAttribute
  const idx = geo.index!
  const hid = Array.from({ length: pos.count }, (_, i) => hides(-pos.getZ(i) / S, pos.getY(i) / S, pos.getX(i) / S))
  const keep: number[] = []
  for (let t = 0; t < idx.count; t += 3) {
    const [a, b, c] = [idx.getX(t), idx.getX(t + 1), idx.getX(t + 2)]
    if (!(hid[a] && hid[b] && hid[c])) keep.push(a, b, c)
  }
  const out = geo.clone()
  out.setIndex(keep)
  return out
}
/** (shared with the other characters on this body) */
export { SKULL, SKULL_R, Tn, smooth }

/** (intoHead: the neck runs up into the head, where there's no real neck of hers to stop inside) */
function torso(intoHead = false): Part[] {
  return [
    E('ribs', [0, 28.6, 0.5], [3.3, 3.6, 2.2], 0),
    // blended wide, or the ribs, waist and pelvis read as three segments
    E('waist', [0, 24.2, 0.6], [2.25, 2.6, 1.9], 2.4),
    E('pelvis', [0, 20.0, 0.4], [3.5, 2.8, 2.5], 2.4),
    ...mirror((s) => E('bust', [s * 1.45, 29.3, 1.7], [1.25, 1.15, 1.1], 0.7)),
    ...mirror((s) => E('seat', [s * 1.6, 18.8, -1.0], [1.6, 1.8, 1.4], 0.8)),
    ...mirror((s) => T('shoulder', [s * 0.8, 32.2, -0.3], at(J.shoulder, s), [1.15, 0.98], 0.9)),
    // stopping inside her real neck, or up into the head
    intoHead ? Tn('neck', [[0, 31.0, -0.4], [0, 34.4, -0.35], [0, 36.3, -0.1]], [1.2, 1.12, 1.05], 0.9) : Tn('neck', [[0, 31.0, -0.4], [0, 34.6, -0.3]], [1.2, 1.2], 0.9),
  ]
}

/** (gloved: the forearm stops inside the glove's cuff, its flared top 11.5 out; the glove is the hand) */
function arms(gloved = false): Part[] {
  return both((s) => {
    const end: V3 = gloved ? [-s * 14.5, 31.1, -0.1] : at(J.wrist, s)
    return [T('upperarm', at(J.shoulder, s), at(J.elbow, s), [0.95, 0.75], 0.5), T('forearm', at(J.elbow, s), end, [0.75, gloved ? 0.66 : 0.6], 0.4)]
  }).flat()
}

/** a hand along her arm (T-pose: out along x), palm down, thumb forward (+z), as big as hers */
function hands(): Part[] {
  return both((s) => {
    const w = at(J.wrist, s)
    const x = (d: number) => w[0]! + s * d
    // the wrist eases from the forearm's round into the palm's flat (a round tube meeting a flat palm pinched)
    const out: Part[] = [E('wrist', [x(0.2), 31.1, -0.1], [0.9, 0.56, 0.8], 0.6), E('palm', [x(1.6), 31.1, -0.1], [1.55, 0.5, 1.2], 0.7)]
    // index (front) to little finger (back), each bending down a little toward the tip
    const off = [0.8, 0.27, -0.27, -0.8]
    const len = [2.6, 2.9, 2.7, 2.1]
    off.forEach((o, i) => {
      const L = len[i]!
      out.push(Tn(`finger${i}`, [[x(3), 31.1, o - 0.1], [x(3 + L * 0.55), 31.0, o * 1.08 - 0.1], [x(3 + L), 30.75, o * 1.12 - 0.1]], [0.3, 0.276, 0.24], 0.15))
    })
    out.push(Tn('thumb', [[x(0.8), 30.85, 0.8], [x(1.9), 30.7, 1.45], [x(2.8), 30.6, 1.7]], [0.42, 0.36, 0.3], 0.3))
    return out
  }).flat()
}

/** the thighs, knees and upper shins, down past the cut of her real lower legs (y 5.5, 1.4 across) and as wide */
function legs(kind: LegsKind): Part[] {
  const L = LEGS[kind]
  return both((s) => {
    const knee = at(J.knee, s)
    return [
      T('thigh', at(J.hip, s), knee, [1.95, 1.0], 0.8),
      // past the cut of her real mesh and as wide there, so the cut's closing patch sits inside it
      T('shin', knee, [knee[0]!, L.shinEnd, 0.4], L.shinR, 0.9),
      E('calf', [knee[0]!, 7.4, -0.05], L.calf, 0.8),
      // (built to the ankle) a round heel over hers, which is low-poly and showed faceted corners and a lump at the back
      ...(L.cut < 4 ? [E('heel', [knee[0]!, 1.0, -0.15], [0.62, 0.82, 0.78], 0.5)] : []),
    ]
  }).flat()
}

/** how far forward the skull's surface is at (x, y), for seating the eyes and the brows */
function frontAt(x: number, y: number): number {
  const q = 1 - ((x - SKULL[0]) / SKULL_R[0]) ** 2 - ((y - SKULL[1]) / SKULL_R[1]) ** 2
  return SKULL[2] + SKULL_R[2] * Math.sqrt(Math.max(0.05, q))
}

interface Eye {
  c: V3
  s: number
}

/** each eyeball's centre: sunk behind the face's front */
const EYES: Eye[] = [-1, 1].map((s) => ({ c: [s * EYE.spacing, EYE.y, frontAt(s * EYE.spacing, EYE.y) - EYE.r * EYE.sink] as V3, s }))
/** across the face from an eye's centre, positive outward (toward its temple) */
const outward = (e: Eye, x: number) => (x - e.c[0]) * e.s

/** the head: the skull, the muzzle, the nose, the flat plate the eyes sit in; the sockets carved; the lids laid over */
function head(fin: Finish): { parts: Part[]; sockets: Part[]; lids: Part[] } {
  const r = EYE.r
  const sz = SKULL[2]
  const skull = E('skull', SKULL, SKULL_R, 0.9)
  // cut off above her jaw in front (below, it padded the jawline and softened the chin), faded out toward the ears (cut
  // all round, it left a step at the nape)
  const underJaw = cut(skull, K(0, 37.6, 0), [0, -1, 0])
  const parts: Part[] = [
    {
      ...skull,
      dist: (x, y, z) => {
        const front = clamp01((x / S - 0.2) / 1.5)
        return skull.dist(x, y, z) + (underJaw.dist(x, y, z) - skull.dist(x, y, z)) * front
      },
    },
    // the band between the mouth and the eyes, where her face meets the built skull and nose
    E('muzzle', [0, 37.5, 3.3], [2.4, 1.05, 1.45], 0.9),
  ]
  // the nose: a bridge down from between the eyes to a round tip and two small wings
  const tipZ = sz + 4.2 + 0.54
  const nt = 0.35
  parts.push(
    Tn('nose', [[0, EYE.y + 0.2, sz + 3.6], [0, EYE.y - 1.1, tipZ]], [0.18, 0.25], 0.5),
    E('nosetip', [0, EYE.y - 1.15, tipZ], [nt, nt * 0.85, nt * 0.9], 0.35),
    ...mirror((s) => E('ala', [s * nt * 0.9, EYE.y - 1.3, tipZ - 0.45], [nt * 0.55, nt * 0.5, nt * 0.55], 0.25)),
  )
  // the skin the eyes sit in: one flat plate across both (a ball of skin round each read as balls wrapped in skin), inside
  // the skull's outline at the temples and under the brows; and the hollow between each eye's outer corner and the
  // skull's side filled, so the face runs flat to the temple
  const depth = 1.4
  parts.push(E('eyeplate', [0, EYE.y - 0.3, EYES[0]!.c[2] + 0.62 * r - depth], [EYE.spacing + 1.5 * r, 1.25 * r, depth], 1.2))
  parts.push(...EYES.map(({ c, s }) => E('temple', [s * (EYE.spacing + 0.95 * r), EYE.y - 0.2, c[2] + 0.2 * r - 0.9], [0.75 * r, 1.1 * r, 0.9], 0.9)))
  // painted eyes: the face left smooth and flat, nothing carved
  if (fin.eyes === 'painted') return { parts, sockets: [], lids: [] }
  // skin in the outer lower corner of each eye, where the ball's side showed bare (the socket carves it off the ball)
  parts.push(...EYES.map(({ c, s }) => E('corner', [c[0] + s * 0.95 * r, c[1] - 0.45 * r, c[2] + 0.15 * r], [0.45 * r, 0.4 * r, 0.5 * r], 0.35)))
  const sockets = EYES.map(({ c }) => ellipsoid('socket', K(...c), [r * 1.04 * S, r * 1.04 * S, r * 1.04 * S], 0))
  // the lids: a shell round the eyeball, kept to its front half (round the whole ball, it wrapped back round the side at
  // the outer corner), above (upper) or below (lower) a plane across the eye
  const lids: Part[] = []
  for (const eye of EYES) {
    const { c } = eye
    const lid = (cover: number, up: boolean, slope: number) => {
      const shell = ellipsoid('lid', K(...c), [r * 1.12 * S, r * 1.12 * S, r * 1.12 * S], 0)
      const y0 = c[1] + (up ? 1 : -1) * r * (1 - 2 * cover)
      const front = K(...c)[0]
      return {
        ...shell,
        dist: (x: number, y: number, z: number) => {
          const edge = (y0 + slope * outward(eye, -z / S)) * S
          return Math.max(shell.dist(x, y, z), up ? edge - y : y - edge, front - x)
        },
      }
    }
    lids.push(lid(fin.lid, true, fin.tilt), lid(EYE.lower, false, EYE.lowerRise))
  }
  return { parts, sockets, lids }
}

/**
 * The heart-shaped face (the pretty finish; painted eyes need no sockets, so the face can be one smooth shape): the
 * skull, wide at the temples and cheekbones and flattened a little in front where the eyes are painted; a lower face
 * sloping back from the cheekbones to the mouth, with a small rounded chin; the nose (the mouth is painted: mouthPatch). Its sides
 * are then drawn in from the cheekbones down to the chin along a rounded curve (see heartClip) — the heart's point.
 */
/**
 * The face's shape under the heart finish (OBJ units): the lower face and the chin (centre, radii), the sides' curve (the
 * half-width `chinW` at the chin's point `chinY`, widening to `cheekW` at the cheekbones' height `cheekY`, as t^`jaw`
 * of the way up: below 1 the jaw stays wide lower down, rounder or squarer), and the nose (how far its tip drops below
 * the eyes, its tip's size).
 */
export interface FaceShape {
  lowerface: { c: V3; r: V3 }
  chin: { c: V3; r: V3 }
  chinY: number
  chinW: number
  cheekY: number
  cheekW: number
  jaw: number
  nose: { drop: number; tip: number }
}
/** Leafos F3's heart */
export const HEART: FaceShape = {
  lowerface: { c: [0, 37.5, 1.6], r: [3.7, 2.9, 2.65] },
  chin: { c: [0, 35.3, 3.05], r: [0.75, 0.62, 0.55] },
  chinY: 34.75,
  chinW: 0.35,
  cheekY: 38.6,
  cheekW: 4.0,
  jaw: 0.58,
  nose: { drop: 1.1, tip: 0.33 },
}

function heartHead(f: FaceShape = HEART): Part[] {
  const sz = SKULL[2]
  const tipZ = sz + 4.2 + 0.54
  const nt = f.nose.tip
  const dy = f.nose.drop
  return [
    E('cranium', SKULL, [SKULL_R[0], SKULL_R[1], SKULL_R[2] - 0.35], 0),
    E('lowerface', f.lowerface.c, f.lowerface.r, 1.4),
    E('chin', f.chin.c, f.chin.r, 0.7),
    Tn('nose', [[0, EYE.y + 0.2, sz + 3.3], [0, EYE.y - dy, tipZ]], [0.16, 0.23], 0.6),
    E('nosetip', [0, EYE.y - dy - 0.05, tipZ], [nt, nt * 0.85, nt * 0.9], 0.35),
    ...mirror((s) => E('ala', [s * nt * 0.9, EYE.y - dy - 0.2, tipZ - 0.45], [nt * 0.55, nt * 0.5, nt * 0.55], 0.25)),
  ]
}
/** the heart's sides: the head's half-width from the cheekbones (y 38.6, 4.0) down to the chin's point (y 34.75), along
 * a rounded curve, all round (behind the jaw, the neck takes over) */
function heartClip(x: number, y: number, z: number, f: FaceShape = HEART): number {
  const t = clamp01((y / S - f.chinY) / (f.cheekY - f.chinY))
  const w = f.chinW + (f.cheekW - f.chinW) * t ** f.jaw
  return (Math.abs(z / S) - w) * S
}

/**
 * The whole surface's field: the body and head with the sockets carved, the lids blended in, and the head trimmed at the
 * sides to the face's circle (above its centre the circle itself; below it a gentle taper along her jaw, where the
 * circle's own lower half cut into her cheeks), faded out above the mouth so the mouth, jaw and chin keep their shape.
 */
/** (gloved: the arms end in the gloves' cuffs, no hands) */
function field(real: Real, fin: Finish, gloved: boolean, legsKind: LegsKind = 'hem', face: FaceShape = HEART) {
  const L = LEGS[legsKind]
  const heart = fin.face === 'heart'
  const hd: ReturnType<typeof head> = heart ? { parts: [], sockets: [], lids: [] } : head(fin)
  const body = [...torso(heart), ...arms(gloved), ...(gloved ? [] : hands()), ...legs(legsKind), ...hd.parts, ...(heart ? [] : [real.face(0.45 * S)]), real.feet(L.k * S, L.cut)]
  // the mouth closed: the parting between her lips filled a little behind their fronts (the colours draw the line)
  if (fin.closedMouth && !heart) body.push(E('lipfill', [0, 36.52, 4.05], [0.95, 0.15, 0.45], 0.12))
  const carved = fieldWith(body, hd.sockets, 0.1 * S)
  // the heart-shaped head, drawn in at the sides, then eased into the neck
  const headParts = heart ? heartHead(face) : []
  const headOf = (x: number, y: number, z: number) => {
    let d = Infinity
    for (const p of headParts) d = smin(d, p.dist(x, y, z), p.k)
    return smax(d, heartClip(x, y, z, face), 0.4 * S)
  }
  const cy = 45.0 - CIRCLE
  return (x: number, y: number, z: number) => {
    let d = carved(x, y, z)
    // (dressed, the body is the same: the clothes are fitted over it, see fitted. Taken in under the blouse instead, it
    // thinned the neck at the collar and stepped out at the sleeves' hems)
    if (heart) return smin(d, headOf(x, y, z), 0.6 * S)
    for (const l of hd.lids) d = smin(d, l.dist(x, y, z), 0.35 * S)
    const yy = y / S
    const fade = clamp01((yy - 36.4) / 0.6)
    if (fade > 0) {
      const a = yy >= cy ? Math.sqrt(Math.max(0.0001, CIRCLE * CIRCLE - (yy - cy) ** 2)) : 3.45 + (CIRCLE - 3.45) * clamp01((yy - 37) / (cy - 37)) ** 0.6
      // curving in a little toward the face and the back, as a head does
      const clip = (Math.hypot(-z / S / a, (x / S - 0.5) / 9) - 1) * a * S
      d = -smin(-d, -(clip - (1 - fade) * 3 * S), 0.45 * S)
    }
    return d
  }
}

/**
 * Laplacian smoothing of an indexed mesh, weighted per vertex by `amount` (0 stays … 1 moves halfway to its neighbours'
 * mean each pass); the normals are recomputed from the faces after.
 */
function relax(geo: THREE.BufferGeometry, amount: (x: number, y: number, z: number) => number, passes: number) {
  const pos = geo.attributes.position as THREE.BufferAttribute
  const idx = geo.index!
  const nbr: Set<number>[] = Array.from({ length: pos.count }, () => new Set())
  for (let i = 0; i < idx.count; i += 3)
    for (let e = 0; e < 3; e++) {
      const a = idx.getX(i + e)
      const b = idx.getX(i + ((e + 1) % 3))
      nbr[a]!.add(b)
      nbr[b]!.add(a)
    }
  const w = Array.from({ length: pos.count }, (_, i) => amount(pos.getX(i), pos.getY(i), pos.getZ(i)))
  const next = new Float32Array(pos.count * 3)
  for (let p = 0; p < passes; p++) {
    for (let i = 0; i < pos.count; i++) {
      const n = nbr[i]!
      let mx = 0
      let my = 0
      let mz = 0
      for (const j of n) {
        mx += pos.getX(j)
        my += pos.getY(j)
        mz += pos.getZ(j)
      }
      const k = n.size ? 0.5 * w[i]! : 0
      const m = n.size || 1
      next[i * 3] = pos.getX(i) + (mx / m - pos.getX(i)) * k
      next[i * 3 + 1] = pos.getY(i) + (my / m - pos.getY(i)) * k
      next[i * 3 + 2] = pos.getZ(i) + (mz / m - pos.getZ(i)) * k
    }
    for (let i = 0; i < pos.count; i++) pos.setXYZ(i, next[i * 3]!, next[i * 3 + 1]!, next[i * 3 + 2]!)
  }
  geo.computeVertexNormals()
}

/**
 * The smoothing, where the grid (sampling her low-poly mesh, and the joins) left faceted bumps: her face but not her lips
 * (smoothed, they lost their fullness), harder the band between the mouth and the eyes, the skin round the eyes (not the
 * lids' edges along the ball, nor up into the brows), and her legs and feet (the toes lightly, or they melt together).
 */
function smoothed(geo: THREE.BufferGeometry, real: Real, fin: Finish, legsKind: LegsKind = 'hem') {
  const L = LEGS[legsKind]
  const feet = real.feet(0, L.cut)
  const near = (p: Part) => (x: number, y: number, z: number) => clamp01(1 - Math.abs(p.dist(x, y, z)) / (0.25 * S))
  const nearFeet = near(feet)
  // the join of her real mesh to the built leg: a band round the cut, smoothed (not the toes)
  if (L.smooth) relax(geo, (x, y, z) => smooth(1.4, 0.3, Math.abs(y / S - L.cut)) * (Math.abs(z / S) > 0.8 ? 1 : 0), L.smooth)
  // and (built to the ankle) the back of the foot, the heel, smoothed harder
  if (L.cut < 4) relax(geo, (x, y, z) => smooth(3.4, 2.6, y / S) * smooth(1.6, 0.9, x / S) * (Math.abs(z / S) > 0.8 ? 1 : 0), 8)
  if (fin.face === 'heart') {
    // the built face is smooth already; only her real feet
    relax(geo, (x, y, z) => nearFeet(x, y, z) * (x / S > 4.4 && y / S < 1.2 ? 0.3 : 1), 3)
    return
  }
  const face = real.face(0)
  const nearFace = near(face)
  relax(geo, (x, y, z) => nearFace(x, y, z) * (1 - smooth(0.15, 0.4, real.lipAt(x, y, z))), fin.faceRelax)
  relax(geo, (x, y, z) => (y / S > 37.25 && y / S < 38.9 && x / S > 2 && Math.abs(z / S) < 3.6 ? 1 : 0), 6)
  relax(
    geo,
    (x, y, z) => {
      let w = 0
      for (const eye of EYES) {
        const c = K(...eye.c)
        const onBall = Math.hypot(x - c[0], y - c[1], z - c[2]) / S - EYE.r
        const dy = y / S - eye.c[1]
        const out = outward(eye, -z / S)
        const inBox = out > -2.0 * EYE.r && out < 2.9 * EYE.r && dy > -1.7 * EYE.r && dy < 1.1 * EYE.r && x / S > eye.c[2] - 1.6 * EYE.r
        if (inBox) w = Math.max(w, clamp01((onBall - 0.2) / 0.3))
      }
      return w
    },
    7,
  )
  relax(geo, (x, y, z) => nearFeet(x, y, z) * (x / S > 4.4 && y / S < 1.2 ? 0.3 : 1), 3)
}

/**
 * The colours: her flat skin; her lips, crisp-edged and full-strength (softened toward the skin, they washed out beside
 * the game's), with the parting between them darker (its inner faces caught the light).
 */
function colours(geo: THREE.BufferGeometry, real: Real, fin: Finish, char?: Char): V3[] {
  const skin = new THREE.Color(char?.skin ?? SKIN)
  const blush = new THREE.Color(char?.blush ?? '#f09a86')
  const lip = new THREE.Color(LIP).lerp(skin, 0.18)
  const parting = new THREE.Color('#6e2a24')
  const pos = geo.attributes.position as THREE.BufferAttribute
  const out: V3[] = []
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    // a blush on each cheek, soft-edged, on the face's front
    const cheek = fin.blush * smooth(1.25, 0.2, Math.hypot(Math.abs(z / S) - 2.35, (y / S - 37.75) * 1.3)) * smooth(1.2, 2.2, x / S)
    // (only the mouth has any paint, and the painted mouth none on the skin)
    if (fin.mouth === 'painted' || y / S < 35.6 || y / S > 37.6 || x / S < 2.5 || Math.abs(z / S) > 1.6) {
      const c = skin.clone().lerp(blush, cheek)
      out.push([c.r, c.g, c.b])
      continue
    }
    // (kept to the mouth's width: at the corners her lip paint thins out over the skin, and read as a smear)
    const w = smooth(0.34, 0.58, real.lipAt(x, y, z)) * smooth(1.45, 1.1, Math.abs(z / S))
    const c = skin.clone().lerp(blush, cheek).lerp(lip, w)
    if (w > 0.25) c.lerp(parting, clamp01((0.12 - Math.abs(y / S - 36.52)) / 0.08) * 0.85)
    // and the corners of the mouth: her paint thins out up over the skin there
    const corner = smooth(0.75, 1.0, Math.abs(z / S)) * smooth(36.8, 37.05, y / S)
    if (corner > 0) c.lerp(skin, corner)
    out.push([c.r, c.g, c.b])
  }
  return out
}

/**
 * A thin tube along points on the skin, each with its normal and half-width across (flattened: `thick` along the normal),
 * closed with a point at each end.
 */
function strip(rows: { p: THREE.Vector3; n: THREE.Vector3; width: number }[], thick: number, flip: boolean): THREE.BufferGeometry {
  const N = rows.length
  const M = 10
  const pos: number[] = []
  for (let i = 0; i < N; i++) {
    const { p, n, width } = rows[i]!
    const along = rows[Math.min(N - 1, i + 1)]!.p.clone().sub(rows[Math.max(0, i - 1)]!.p).normalize()
    // across, on the skin
    const up = n.clone().cross(along).normalize()
    if (up.y < 0) up.negate()
    const centre = p.clone().addScaledVector(n, thick * 0.4)
    for (let j = 0; j < M; j++) {
      const a = (j / M) * Math.PI * 2
      const q = centre
        .clone()
        .addScaledVector(up, Math.cos(a) * width)
        .addScaledVector(n, Math.sin(a) * thick)
      pos.push(q.x, q.y, q.z)
    }
  }
  for (const r of [rows[0]!, rows[N - 1]!]) {
    const e = r.p.clone().addScaledVector(r.n, thick * 0.4)
    pos.push(e.x, e.y, e.z)
  }
  const index: number[] = []
  for (let i = 0; i + 1 < N; i++)
    for (let j = 0; j < M; j++) {
      const a = i * M + j
      const b = i * M + ((j + 1) % M)
      index.push(a, a + M, b, b, a + M, b + M)
    }
  const first = N * M
  for (let j = 0; j < M; j++) {
    index.push(first, j, (j + 1) % M)
    index.push(first + 1, (N - 1) * M + ((j + 1) % M), (N - 1) * M + j)
  }
  // the two sides' strips run in opposite directions across the face, so one's rings turn the other way: wound as they
  // are, its faces pointed inward and it showed inside out
  if (flip) for (let t = 0; t < index.length; t += 3) [index[t + 1], index[t + 2]] = [index[t + 2]!, index[t + 1]!]
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setIndex(index)
  geo.computeVertexNormals()
  return geo
}

/**
 * The brows as pieces of their own laid on the forehead (carved into the skin and coloured, their edges came out ragged):
 * each along an arch over its eye, blunt at the inner end, thickest a third of the way out, tapering to a point at the
 * outer end, sitting on the skin found under it.
 */
/**
 * (shape: a character's own brows (Char.brow); with a `join`, each runs on in from its inner end over the nose as a
 * lower, thinner bridge, and the two meet in the middle)
 */
function brows(f: (x: number, y: number, z: number) => number, fin: Finish, shape: Char['brow'] = { ...fin.brow, join: 0 }): THREE.BufferGeometry[] {
  const N = 28
  const NB = shape.join ? 9 : 0
  const row = (x: number, y: number, width: number) => {
    const hit = hitSurface(f, K(x, y, frontAt(x, y) + 2), [-1, 0, 0], 4 * S)
    return { p: new THREE.Vector3(...hit.p), n: new THREE.Vector3(...hit.n), width: width * S }
  }
  return EYES.map((eye) => {
    const base = eye.c[1] + EYE.r + BROW.lift
    // the bridge: from just past the middle out to the brow's inner end (u 0 … 1), dipping a little at the middle
    const inner = eye.c[0] - eye.s * BROW.w
    const bridge = Array.from({ length: NB }, (_, i) => {
      const u = i / NB
      const x = -eye.s * 0.06 + (inner + eye.s * 0.06) * u
      return row(x, base - 0.06 * (1 - u) ** 2, shape.width * shape.join * (0.9 + 0.1 * u) + 0.012)
    })
    // along the brow: t 0 at the inner end … 1 at the outer
    const rows = Array.from({ length: N }, (_, i) => {
      const t = i / (N - 1)
      const x = eye.c[0] + eye.s * (t * 2 - 1) * BROW.w
      const peak = t < 0.62 ? 1 - ((t - 0.62) / 0.62) ** 2 : 1 - ((t - 0.62) / 0.38) ** 2
      return row(x, base + shape.arch * peak, shape.width * Math.max(shape.join, smooth(0, 0.14, t) ** 0.5) * (1 - t ** 1.7) + 0.012)
    })
    return strip([...bridge, ...rows], BROW.thick * S, eye.s > 0)
  })
}

/**
 * The lash lines, pieces of their own along each upper lid's edge (painted on, they came out ragged): on the lid's shell
 * round the ball, from the inner corner to a little past the outer one, thickest at the middle, flicked up at the end.
 */
function lashes(fin: Finish): THREE.BufferGeometry[] {
  const N = 24
  const shell = EYE.r * 1.12
  return EYES.map((eye) => {
    const centre = new THREE.Vector3(...K(...eye.c))
    const rows = Array.from({ length: N }, (_, i) => {
      const t = i / (N - 1)
      // (with a flick, running on past the outer corner and up)
      const out = (t * 2 - 1) * (0.97 + 0.12 * fin.lash.flick) * shell
      const up = EYE.r * (1 - 2 * fin.lid) + fin.tilt * out + (0.075 + 0.35 * fin.lash.flick) * smooth(0.78, 1, t) * shell
      const fwd = Math.sqrt(Math.max(0.0001, shell * shell - out * out - up * up))
      const p = new THREE.Vector3(...K(eye.c[0] + eye.s * out, eye.c[1] + up, eye.c[2] + fwd))
      return { p, n: p.clone().sub(centre).normalize(), width: (fin.lash.base + fin.lash.swell * Math.sin(Math.PI * Math.min(1, t * 1.1))) * S }
    })
    return strip(rows, LASH_THICK * S, eye.s > 0)
  })
}
/** the lash line's half-thickness along the eye (OBJ units) */
const LASH_THICK = 0.03

/**
 * An eyeball: a sphere whose texture coordinates run out from its front (./paint.ts draws the iris and pupil on them):
 * v from 1 at the front to 0 at twice the iris's angle, u round the front, so the iris comes out a true circle.
 */
function eyeball({ c, s }: Eye, fin: Finish): { geo: THREE.BufferGeometry; uv: [number, number][] } {
  const g = new THREE.SphereGeometry(EYE.r * S, 64, 48)
  const pos = g.attributes.position as THREE.BufferAttribute
  const nor = g.attributes.normal as THREE.BufferAttribute
  // forward, turned a touch out (or in)
  const f = new THREE.Vector3(...K(s * fin.aim, 0, 1)).normalize()
  const e1 = new THREE.Vector3(0, 1, 0).addScaledVector(f, -f.y).normalize()
  const e2 = f.clone().cross(e1)
  const centre = new THREE.Vector3(...K(...c))
  const uv: [number, number][] = []
  const n = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    n.set(nor.getX(i), nor.getY(i), nor.getZ(i))
    const a = Math.acos(Math.max(-1, Math.min(1, n.dot(f))))
    uv.push([(Math.atan2(n.dot(e2), n.dot(e1)) / (2 * Math.PI) + 1) % 1, Math.max(0, 1 - a / (2 * fin.iris))])
    pos.setXYZ(i, pos.getX(i) + centre.x, pos.getY(i) + centre.y, pos.getZ(i) + centre.z)
  }
  return { geo: g, uv }
}

/**
 * Her hair, rebuilt for the bare head (the game's was a helmet round her big mask), coloured by vertex in her game hair's
 * dark brown, streaked along its fall; always her two tufts behind the shoulders, hanging from the back of the head and
 * splitting into points. The styles:
 *   bob     a cap parted down the middle, falls beside the face to the jaw, fuller at the back to the nape, the face open
 *           up to a hairline over the brows (the user: the look wasn't pretty; its fringe stood as a shelf)
 *   soft    the bob thinner over the skull, its hairline higher and rounded off
 *   swept   parted on her left, a bang swept across the forehead to the right temple, the forehead otherwise open, and a
 *           face-framing lock tapering down each side
 *   back    pulled back off the face (the hairline at her natural forehead, the temples open), no falls, a wisp before
 *           each ear, the tufts fuller
 */
function hairField(style: NonNullable<Look['hair']>): (x: number, y: number, z: number) => number {
  const cap = E('cap', [0, 40.55, 0.35], [4.75, 5.05, 5.1], 0)
  // (all but the bob: the cap a layer on the skull that thins to nothing at the hairline, so the hair grows out of the
  // skin there; at full thickness to the edge it read as a helmet)
  const scalp = E('scalp', SKULL, SKULL_R, 0)
  const curtains = style === 'back' ? [] : mirror((s) => E('curtain', [s * 4.1, 38.3, 0.4], [0.85, 3.3, 3.1], 1.0))
  const back = style === 'back' ? E('back', [0, 38.6, -2.2], [4.2, 3.2, 2.6], 1.2) : E('back', [0, 38.0, -2.1], [4.5, 3.8, 2.9], 1.2)
  const fat = style === 'back' ? 1.2 : 1
  const tufts = mirror((s) => Tn('tuft', [[s * 2.6, 35.8, -3.3], [s * 3.9, 32.0, -4.1], [s * 4.6, 29.2, -4.4]], [0.9 * fat, 1.15 * fat, 0.9 * fat], 0.6))
  // the tufts' ends split into points
  const points = both((s) =>
    [-0.5, 0, 0.5].map((o, i) => Tn(`tip${i}`, [[s * 4.6 + o * 0.6, 29.6, -4.4 + o * 0.3], [s * (4.9 + o * 0.9), 26.6 + Math.abs(o) * 0.8, -4.6 + o * 0.5]], [0.55 * fat, 0.05], 0.4)),
  ).flat()
  const parts = [cap, ...curtains, back, ...tufts, ...points]
  // what lies on the face after it's opened: the swept bang and the framing locks, the wisps
  const over: Part[] =
    style === 'swept'
      ? mirror((s) => Tn('lock', [[s * 3.8, 40.8, 2.1], [s * 3.95, 37.6, 2.0], [s * 3.65, 34.2, 1.9]], [0.55, 0.45, 0.07], 0.6))
      : style === 'back'
        ? mirror((s) => Tn('wisp', [[s * 4.05, 41.0, 1.4], [s * 4.12, 38.8, 1.8], [s * 3.95, 37.1, 2.1]], [0.22, 0.16, 0.03], 0.3))
        : []
  // the part, a shallow groove from the hairline back over the crown (on her left, swept)
  const px = style === 'swept' ? 1.3 : 0
  // (starting back from the hairline, where the thinned hair is too thin for it)
  const part = Tn('part', [[px, 45.2, 1.6], [px * 0.85, 45.6, 0.4], [px * 0.6, 45.3, -1.8]], [0.1, 0.12, 0.1], 0)
  // the face's opening. The bob's: a window, its half-width and a hairline arching over the brows. The others' (the user:
  // that hairline was bad, a hard window with corners): a rounded opening (a superellipse, its half-width, its top, its
  // half-height, its squareness), curving down toward the temples, its top broken into pointed lock tips like bangs (how
  // many across, how far down), or a slight widow's peak
  const open =
    style === 'bob'
      ? { w: 3.72, top: 42.35, drop: 0.55, round: 0.25, h: 0, p: 0, locks: 0, depth: 0, peak: 0 }
      : style === 'soft'
        ? { w: 3.8, top: 43.0, drop: 0, round: 0.2, h: 5.5, p: 2.4, locks: 3.5, depth: 0.7, peak: 0 }
        : style === 'swept'
          ? { w: 3.8, top: 43.6, drop: 0, round: 0.2, h: 5.8, p: 2.4, locks: 4, depth: 0.6, peak: 0 }
          : { w: 4.25, top: 44.0, drop: 0, round: 0.2, h: 6.2, p: 2.2, locks: 0, depth: 0, peak: 0.45 }
  // swept: the hairline itself sweeps down from the part (on her left, +x) to her right temple, a fringe across the brow
  const sweep = (ox: number) => (style === 'swept' ? -1.9 * smooth(1.3, -3.4, ox) ** 0.85 : 0)
  return (x, y, z) => {
    const [ox, oy, oz] = [-z / S, y / S, x / S]
    // the face left open: in front, below the hairline, inside the falls
    let faceObj: number
    if (style === 'bob') {
      const hairline = open.top - open.drop * (ox / open.w) ** 2
      faceObj = Math.max(Math.abs(ox) - open.w, oy - hairline, 0.9 - oz)
    } else {
      const lift = oy - sweep(ox)
      const dy = lift - (open.top - open.h)
      const se = (Math.abs(ox) / open.w) ** open.p + (Math.abs(dy) / open.h) ** open.p
      let edge = (se ** (1 / open.p) - 1) * Math.min(open.w, open.h * 0.6)
      // near the top edge: the locks and the peak, hair reaching down into it. Each lock wide, coming to a soft point at
      // its tip, a gentle notch up between neighbours (narrow triangles read as a spiky crown)
      const nearTop = smooth(open.top - open.h * 0.55, open.top, lift)
      if (open.locks) {
        const u = (ox / (2 * open.w)) * open.locks + 0.5
        const tri = 1 - Math.abs(2 * (u - Math.floor(u)) - 1)
        edge += open.depth * (1 - (1 - tri) ** 0.55) * nearTop
      }
      if (open.peak) edge += open.peak * Math.max(0, 1 - Math.abs(ox) / 0.7) * nearTop
      faceObj = Math.max(edge, 0.9 - oz)
    }
    let d = Infinity
    for (const p of parts) {
      // the cap thinning toward the face's edge (within 1.4 of it), all but the bob
      const pd = p === cap && style !== 'bob' ? scalp.dist(x, y, z) - (0.07 + 0.43 * smooth(-0.1, 1.4, -faceObj)) * S : p.dist(x, y, z)
      d = smin(d, pd, p.k)
    }
    d = smax(d, -faceObj * S, open.round * S)
    for (const p of over) d = smin(d, p.dist(x, y, z), p.k)
    // cut level at the bottom of the falls (the jaw at the sides, the nape behind), not the tufts
    const bottom = (34.6 - oy + (oz > 0 ? 1.4 * Math.min(1, oz / 2) : 0)) * S
    const tuft = Math.min(...tufts.map((t) => t.dist(x, y, z)), ...points.map((t) => t.dist(x, y, z)))
    d = Math.min(smax(d, bottom, 0.3 * S), tuft)
    return smax(d, -part.dist(x, y, z), 0.12 * S)
  }
}

/**
 * Anime hair made of locks (the user, on the smooth hair: "the hair geometry doesn't look like the style we are looking
 * for"): a thin layer on the scalp (the gaps between locks show hair, not skin), and over it tapered clumps from the
 * crown, each ending in a soft point, blended just enough to crease between them — bangs whose tips make the hairline
 * (P1's centre part, P2's swept from a part on her left, the hairlines the user liked), a lock framing each side of the
 * face down to the jaw, locks falling round the sides and the back to the nape, and her two tufts behind.
 */
function lockHair(style: 'soft' | 'swept'): { f: (x: number, y: number, z: number) => number; parts: Part[] } {
  const [cx, cy, cz] = SKULL
  const [rx, ry, rz] = SKULL_R
  /** a point on the skull at azimuth `az` (0 forward, + toward her left) and height y, lifted off it by `lift`; below
   * the skull's middle the hair hangs straight, flaring out a little */
  const on = (az: number, y: number, lift: number): V3 => {
    // (below the middle, falling in a little toward the jaw and the nape: hanging straight it stood out like a helmet)
    const q = y >= cy ? Math.sqrt(Math.max(0.0001, 1 - ((y - cy) / ry) ** 2)) : 1 - (cy - y) * 0.035
    const p: V3 = [cx + rx * q * Math.sin(az), y, cz + rz * q * Math.cos(az)]
    const n = norm3([(p[0] - cx) / rx ** 2, y >= cy ? (y - cy) / ry ** 2 : 0, (p[2] - cz) / rz ** 2])
    const l = lift
    return [p[0] + n[0] * l, p[1] + n[1] * l, p[2] + n[2] * l]
  }
  /** the azimuth of the point on the skull's front at across-position x and height y */
  const azAt = (x: number, y: number) => {
    const q = y >= cy ? Math.sqrt(Math.max(0.0001, 1 - ((y - cy) / ry) ** 2)) : 1
    return Math.asin(Math.max(-0.99, Math.min(0.99, (x - cx) / (rx * q))))
  }
  const LK = 0.3
  /** a lock along points (az, y) with radii, each point sitting on the skull by its own radius, less `tuck` (the tips
   * tucking in toward the head; hanging straight out they read as spikes) */
  const lock = (name: string, path: [number, number][], r: number[], tuck: number[] = []) =>
    Tn(
      name,
      path.map(([az, y], i) => on(az, y, r[i]! * 0.5 - (tuck[i] ?? 0))),
      r,
      LK,
    )
  // the opening for the face, as the hairlines the user liked (a rounded window, see hairField)
  const open = style === 'soft' ? { w: 3.8, top: 43.0, h: 5.5, p: 2.4 } : { w: 3.8, top: 43.6, h: 5.8, p: 2.4 }
  const sweep = (ox: number) => (style === 'swept' ? -1.9 * smooth(1.3, -3.4, ox) ** 0.85 : 0)
  const topAt = (ox: number) => open.top - open.h + open.h * Math.max(0, 1 - (Math.abs(ox) / open.w) ** open.p) ** (1 / open.p) + sweep(ox)
  // bangs: from the part down over the forehead, their tips a little into the opening, curving the way they fall
  const part = style === 'soft' ? 0 : 1.3
  const tips = style === 'soft' ? [-3.05, -1.95, -0.8, 0.8, 1.95, 3.05] : [3.0, 1.9, 0.6, -0.8, -2.1, -3.3]
  const bangs = tips.map((xt, i) => {
    const xr = style === 'soft' ? Math.sign(xt) * 0.3 : part
    // (never down past the brows)
    const yt = Math.max(41.75, topAt(xt) - (i % 2 ? 0.35 : 0.55))
    const path: [number, number][] = [0, 0.3, 0.55, 0.8, 1].map((t) => {
      const x = xr + (xt - xr) * t ** 0.75
      const y = 45.1 + (yt - 45.1) * t
      return [azAt(x, y), y]
    })
    return lock(`bang${i}`, path, [0.6, 0.85, 0.8, 0.52, 0.07])
  })
  // the rest, by azimuth: framing locks in front of the ears, then round the sides and the back
  // (wide and overlapping, rooted a little down from the crown so they don't all pile up on it, the tips tucked in)
  const fall = (az: number, yEnd: number, r = 1, curl = 0): Part =>
    lock(
      'lock',
      [
        [az * 0.6, 44.4],
        [az * 0.9, 43.2],
        [az, 41.4],
        [az, 39.4],
        [az - curl * Math.sign(az) * 0.15, (39.4 + yEnd) / 2],
        [az - curl * Math.sign(az) * 0.3, yEnd],
      ],
      [0.65 * r, 0.85 * r, 0.95 * r, 0.9 * r, 0.65 * r, 0.08],
      [0, 0, 0, 0, 0.15, 0.4],
    )
  const falls = [
    ...[1, -1].flatMap((s) => [
      fall(s * 1.2, 35.1, 0.85, 1),
      fall(s * 1.5, 35.5),
      fall(s * 1.8, 35.2),
      fall(s * 2.1, 35.7),
      fall(s * 2.4, 35.4),
      fall(s * 2.7, 35.9),
      fall(s * 2.98, 35.6),
    ]),
  ]
  const tufts = mirror((s) => Tn('tuft', [[s * 2.6, 35.8, -3.3], [s * 3.9, 32.0, -4.1], [s * 4.6, 29.2, -4.4]], [0.9, 1.15, 0.9], 0.6))
  const points = both((s) =>
    [-0.5, 0, 0.5].map((o, i) => Tn(`tip${i}`, [[s * 4.6 + o * 0.6, 29.6, -4.4 + o * 0.3], [s * (4.9 + o * 0.9), 26.6 + Math.abs(o) * 0.8, -4.6 + o * 0.5]], [0.55, 0.05], 0.4)),
  ).flat()
  const scalp = E('scalp', SKULL, SKULL_R, 0)
  const faceOf = (ox: number, oy: number, oz: number) => {
    const dy = oy - sweep(ox) - (open.top - open.h)
    const se = (Math.abs(ox) / open.w) ** open.p + (Math.abs(dy) / open.h) ** open.p
    return Math.max((se ** (1 / open.p) - 1) * Math.min(open.w, open.h * 0.6), 0.9 - oz)
  }
  const around = [...falls, ...tufts, ...points]
  const f = (x: number, y: number, z: number) => {
    const [ox, oy, oz] = [-z / S, y / S, x / S]
    const face = faceOf(ox, oy, oz)
    // the scalp layer, thinning to nothing at the opening's edge, and nothing below the nape
    // (thicker over the crown, smoothing where the locks start)
    let d = scalp.dist(x, y, z) - (0.05 + (0.25 + 0.25 * smooth(42.5, 44.5, oy)) * smooth(-0.1, 1.2, -face)) * S
    d = smax(d, (35.8 - oy) * S, 0.3 * S)
    for (const p of around) d = smin(d, p.dist(x, y, z), LK * S)
    // the face kept clear of all but the bangs
    d = smax(d, -face * S, 0.2 * S)
    for (const p of bangs) d = smin(d, p.dist(x, y, z), LK * S)
    return d
  }
  return { f, parts: [...bangs, ...around] }
}
const norm3 = (v: V3): V3 => {
  const l = Math.hypot(...v) || 1
  return [v[0] / l, v[1] / l, v[2] / l]
}

function hair(style: NonNullable<Look['hair']>): { geo: THREE.BufferGeometry; color: V3[] } {
  if (style === 'soft' || style === 'swept') return shadedLocks(lockHair(style).f)
  const f = hairField(style)
  const geo = simplifyMesh(surfaceNets(f, [-6 * S, 25 * S, -7 * S], [6.5 * S, 46.5 * S, 7 * S], H), SIMPLIFY)
  const base = new THREE.Color('#4b3019')
  const pos = geo.attributes.position as THREE.BufferAttribute
  const color: V3[] = []
  for (let i = 0; i < pos.count; i++) {
    const [ox, oy, oz] = [-pos.getZ(i) / S, pos.getY(i) / S, pos.getX(i) / S]
    // streaks: noise stretched along the fall (round the head it changes fast, down it slowly)
    const a = Math.atan2(ox, oz)
    const n = vnoise(a * 9, oy * 0.35, 0.5) * 0.7 + vnoise(a * 23, oy * 0.8, 3.1) * 0.3
    const k = 0.78 + 0.42 * n
    color.push([base.r * k, base.g * k, base.b * k])
  }
  return { geo, color }
}

/**
 * The lock hair, meshed and shaded anime-style by vertex: a mid brown, darker in the creases between locks (where the
 * field finds other hair close in front of the surface), and a shine band across the top, zigzagging lock by lock.
 */
function shadedLocks(f: (x: number, y: number, z: number) => number): { geo: THREE.BufferGeometry; color: V3[] } {
  const geo = simplifyMesh(surfaceNets(f, [-6 * S, 25 * S, -7 * S], [6.5 * S, 46.5 * S, 7 * S], H), SIMPLIFY)
  const base = new THREE.Color('#553520')
  const crease = new THREE.Color('#24150c')
  const shine = new THREE.Color('#9a6e4c')
  const pos = geo.attributes.position as THREE.BufferAttribute
  const nor = geo.attributes.normal as THREE.BufferAttribute
  const color: V3[] = []
  const r = 0.3 * S
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    const [nx, ny, nz] = [nor.getX(i), nor.getY(i), nor.getZ(i)]
    const occ = clamp01(1 - f(x + nx * r, y + ny * r, z + nz * r) / r)
    const az = Math.atan2(-z / S - SKULL[0], x / S - SKULL[2])
    const band = SKULL[1] + 3.3 + 0.28 * Math.sin(az * 16)
    const lit = smooth(0.34, 0.2, Math.abs(y / S - band)) * smooth(-0.2, 0.3, ny)
    const c = base.clone().lerp(shine, 0.65 * lit).lerp(crease, 0.75 * occ)
    color.push([c.r, c.g, c.b])
  }
  return { geo, color }
}

/** the painted eyes' patch: half its width and height round each eye's centre (OBJ units), and how far it runs past
 * the eye (in half-widths) for the lash's flick */
const PAINT = { w: 1.22, h: 1.45, flick: 0.35 }

type Patch = { geo: THREE.BufferGeometry; color: V3[]; uv: [number, number][] }

/**
 * A patch laid on the skin for painting (./paint.ts): a grid over (u, v), each point placed at `at(u, v)` (OBJ x, y) on
 * the skin found under it along the view, lifted a hair off it; its uvs are (u, v). `flip` when u runs toward her right
 * (−x), so the faces still point out. `side` goes in the vertex colour's red.
 */
function skinPatch(f: (x: number, y: number, z: number) => number, at: (u: number, v: number) => [number, number], us: [number, number], vs: [number, number], flip: boolean, side = 0): Patch {
  const NU = 40
  const NV = 30
  const pos: number[] = []
  const uv: [number, number][] = []
  for (let j = 0; j < NV; j++)
    for (let i = 0; i < NU; i++) {
      const u = us[0] + ((us[1] - us[0]) * i) / (NU - 1)
      const v = vs[0] + ((vs[1] - vs[0]) * j) / (NV - 1)
      const [x, y] = at(u, v)
      const hit = hitSurface(f, K(x, y, frontAt(x, y) + 2), [-1, 0, 0], 4 * S)
      pos.push(hit.p[0] + hit.n[0] * 0.03 * S, hit.p[1] + hit.n[1] * 0.03 * S, hit.p[2] + hit.n[2] * 0.03 * S)
      uv.push([u, v])
    }
  const index: number[] = []
  for (let j = 0; j + 1 < NV; j++)
    for (let i = 0; i + 1 < NU; i++) {
      const a = j * NU + i
      if (flip) index.push(a, a + NU, a + 1, a + 1, a + NU, a + NU + 1)
      else index.push(a, a + 1, a + NU, a + 1, a + NU + 1, a + NU)
    }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setIndex(index)
  geo.computeVertexNormals()
  return { geo, uv, color: uv.map((): V3 => [side, 1, 1]) }
}

/**
 * The painted eyes' patches: over each eye, its uvs the eye's own frame (u outward from the eye's middle, v up, both in
 * half-sizes), the side in the red (1: her right) so both eyes look the same way.
 */
function eyePatches(f: (x: number, y: number, z: number) => number): Patch[] {
  return EYES.map((eye) =>
    skinPatch(f, (u, v) => [eye.c[0] + eye.s * u * PAINT.w, eye.c[1] + v * PAINT.h], [-1.1, 1 + PAINT.flick], [-1.0, 1.25], eye.s < 0, eye.s < 0 ? 1 : 0),
  )
}

/** the painted mouth: its middle's height, and its half-width (OBJ units); its uvs are in half-widths */
const MOUTH = { y: 36.56, w: 0.95 }
/** the painted mouth's patch, over the mouth: u across (toward her left), v up, in the mouth's half-widths */
function mouthPatch(f: (x: number, y: number, z: number) => number): Patch {
  return skinPatch(f, (u, v) => [u * MOUTH.w, MOUTH.y + v * MOUTH.w], [-1.3, 1.3], [-0.9, 0.7], false)
}

/** the grid step the body is meshed at (kit units) */
const H = 0.004

/**
 * Leafos bare, as the mesh record the rig takes (T-pose, the kit's frame): skin, brows, lash lines and eyeballs (or,
 * with the pretty finish, painted eyes). With hair,
 * she's dressed in `outfit` (the game's model, whose cloth is fitted over her: fitted), no hands (the gloves are hers).
 */
/** how far the clothes stand off the body at least (OBJ units): enough that the body doesn't come through the middle of
 * the game's big cloth triangles, whose corners alone are pushed out (at 0.1 the shoulders showed through the sleeves) */
const CLOTH_GAP = 0.28

/**
 * The game's outfit (the pieces in its cloth texture: the blouse and sleeves, the sash, the trousers, the gloves; cut to
 * her body, and the rebuilt one is built on her measurements) added to `o`, pushed out along the body's field so the body
 * shows through nowhere and keeps its shape: every vertex near the body by the same CLOTH_GAP (pushed each to the same
 * distance, the blouse and the shoulder pieces over it met on one surface and fought), any inside it out to the gap too,
 * fading out away from the body.
 */
function fittedPositions(src: Obj, f: (x: number, y: number, z: number) => number): V3[] {
  const used = new Set((src.groups.get('cloth') ?? []).map(([v]) => v))
  const e = 0.002
  return src.v.map((p, i): V3 => {
      if (!used.has(i)) return p
      const d = f(...p) / S
      // (more over the shoulders' tops, where they curve most between the sleeves' corners and showed through)
      const gap = CLOTH_GAP + 0.2 * smooth(31.2, 32.2, p[1] / S) * smooth(2.8, 3.8, Math.abs(p[2] / S))
      const push = (gap + Math.max(0, -d)) * smooth(3 * gap, 1.5 * gap, d) * S
      if (push <= 0) return p
      const g = [f(p[0] + e, p[1], p[2]) - f(p[0] - e, p[1], p[2]), f(p[0], p[1] + e, p[2]) - f(p[0], p[1] - e, p[2]), f(p[0], p[1], p[2] + e) - f(p[0], p[1], p[2] - e)]
      const l = Math.hypot(...g) || 1
      return [p[0] + (g[0]! / l) * push, p[1] + (g[1]! / l) * push, p[2] + (g[2]! / l) * push]
  })
}
function fitted(o: Obj, src: Obj, v: V3[]) {
  const [v0, t0, n0] = [o.v.length, o.vt.length, o.vn.length]
  o.v.push(...v)
  o.vt.push(...src.vt)
  o.vn.push(...src.vn)
  o.groups.set('cloth', (src.groups.get('cloth') ?? []).map(([v, t, n]) => [v + v0, t + t0, n + n0]))
}

/** how far out along its normal a patch of skin looks for cloth over it (OBJ units), and how many rings of skin are kept
 * inside every hem and cuff, so no gap opens when the cloth moves off the body */
const COVER = { reach: 1.6, keep: 2 }

/**
 * The body with the skin under the clothes taken away (the user: skin came through the clothes in many places; "don't
 * apply texture to the skin where skin doesn't show and we have cloths on"): a vertex is covered when a ray out along its
 * normal meets the cloth within COVER.reach; a triangle goes when all its vertices are covered and none is within
 * COVER.keep rings of an uncovered one.
 */
function uncovered(geo: THREE.BufferGeometry, cloth: [V3, V3, V3][]): THREE.BufferGeometry {
  const grid = new RayGrid(cloth, 0.03)
  const pos = geo.attributes.position as THREE.BufferAttribute
  const nor = geo.attributes.normal as THREE.BufferAttribute
  const idx = geo.index!
  const covered = new Uint8Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    const n: V3 = [nor.getX(i), nor.getY(i), nor.getZ(i)]
    const o: V3 = [pos.getX(i) + n[0] * 0.01 * S, pos.getY(i) + n[1] * 0.01 * S, pos.getZ(i) + n[2] * 0.01 * S]
    covered[i] = grid.hit(o, n, COVER.reach * S) ? 1 : 0
  }
  // keep the rings next to the skin that shows
  const nbr: number[][] = Array.from({ length: pos.count }, () => [])
  for (let t = 0; t < idx.count; t += 3)
    for (let e = 0; e < 3; e++) {
      const a = idx.getX(t + e)
      const b = idx.getX(t + ((e + 1) % 3))
      nbr[a]!.push(b)
      nbr[b]!.push(a)
    }
  for (let ring = 0; ring < COVER.keep; ring++) {
    const was = covered.slice()
    for (let i = 0; i < pos.count; i++) if (was[i] && nbr[i]!.some((j) => !was[j])) covered[i] = 0
  }
  const keep: number[] = []
  for (let t = 0; t < idx.count; t += 3) {
    const [a, b, c] = [idx.getX(t), idx.getX(t + 1), idx.getX(t + 2)]
    if (!(covered[a] && covered[b] && covered[c])) keep.push(a, b, c)
  }
  const out = geo.clone()
  out.setIndex(keep)
  return out
}

export function bareObj(real: Real, look: Look = { pretty: false, hair: null }, outfit?: Obj, char?: Char): Obj {
  const fin = look.pretty ? PRETTY : PLAIN
  const clothed = look.hair !== null || !!char
  const lk = look.legs ?? 'hem'
  // (Leafos dressed wears her gloves; a character built here has her hands)
  const f = field(real, fin, clothed && !char, lk, char?.face)
  const raw = surfaceNets(f, [-5 * S, -0.5 * S, -24 * S], [8 * S, (SKULL[1] + SKULL_R[1] + 1) * S, 24 * S], H)
  smoothed(raw, real, fin, lk)
  // coloured before it's thinned, and the thinning told to keep the colour (coloured after, the big triangles left round
  // the mouth spread the lips' paint into a smear at the corner)
  raw.setAttribute('color', new THREE.Float32BufferAttribute(colours(raw, real, fin, char).flat(), 3))
  const geo = simplifyMesh(raw, { ...SIMPLIFY, weights: { ...SIMPLIFY.weights, color: 3 } })
  // dressed: the outfit fitted over the body, and the body's skin under it taken away
  const clothV = outfit ? fittedPositions(outfit, f) : null
  const clothTris: [V3, V3, V3][] = []
  const ct = outfit?.groups.get('cloth') ?? []
  if (clothV) for (let i = 0; i < ct.length; i += 3) clothTris.push([clothV[ct[i]![0]]!, clothV[ct[i + 1]![0]]!, clothV[ct[i + 2]![0]]!])
  // (a character's own clothes, built round the body)
  const worn = char?.garments(f) ?? []
  for (const g of worn) {
    if (!g.covers) continue
    const p = g.geo.attributes.position as THREE.BufferAttribute
    const at = (i: number): V3 => [p.getX(i), p.getY(i), p.getZ(i)]
    const ix = g.geo.index!
    for (let i = 0; i < ix.count; i += 3) clothTris.push([at(ix.getX(i)), at(ix.getX(i + 1)), at(ix.getX(i + 2))])
  }
  const covered = clothTris.length ? uncovered(geo, clothTris) : geo
  const body = char?.hides ? without(covered, char.hides) : covered
  const col = body.attributes.color as THREE.BufferAttribute
  const o: Obj = { v: [], vt: [], vn: [], groups: new Map() }
  append(o, body, 'bare', Array.from({ length: col.count }, (_, i): V3 => [col.getX(i), col.getY(i), col.getZ(i)]))
  // dressed: the body without the outfit too (its hands, not taken in under the blouse), for the stage's Undress switch
  if (clothed) {
    const nude = surfaceNets(field(real, fin, false, lk, char?.face), [-5 * S, -0.5 * S, -24 * S], [8 * S, (SKULL[1] + SKULL_R[1] + 1) * S, 24 * S], H)
    smoothed(nude, real, fin, lk)
    nude.setAttribute('color', new THREE.Float32BufferAttribute(colours(nude, real, fin, char).flat(), 3))
    const ng = simplifyMesh(nude, { ...SIMPLIFY, weights: { ...SIMPLIFY.weights, color: 3 } })
    const nc = ng.attributes.color as THREE.BufferAttribute
    append(o, ng, 'bareNude', Array.from({ length: nc.count }, (_, i): V3 => [nc.getX(i), nc.getY(i), nc.getZ(i)]))
  }
  const white = (g: THREE.BufferGeometry) => Array.from({ length: (g.attributes.position as THREE.BufferAttribute).count }, (): V3 => [1, 1, 1])
  for (const b of brows(f, fin, char?.brow)) append(o, b, 'bareBrows', white(b))
  for (const g of worn) append(o, g.geo, g.key, g.color, g.uv)
  if (fin.eyes === 'painted') for (const p of eyePatches(f)) append(o, p.geo, 'bareEyePaint', p.color, p.uv)
  if (fin.mouth === 'painted') {
    const m = mouthPatch(f)
    append(o, m.geo, 'bareMouthPaint', m.color, m.uv)
  }
  else {
    for (const l of lashes(fin)) append(o, l, 'bareLashes', white(l))
    for (const eye of EYES) {
      const b = eyeball(eye, fin)
      append(o, b.geo, 'bareEyes', Array.from({ length: b.uv.length }, (): V3 => [1, 1, 1]), b.uv)
    }
  }
  if (outfit && clothV) fitted(o, outfit, clothV)
  if (char) {
    const h = char.hair()
    append(o, h.geo, 'bareHair', h.color)
  } else if (look.hair) {
    const h = hair(look.hair)
    append(o, h.geo, 'bareHair', h.color)
  }
  return o
}
