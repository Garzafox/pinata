// PROTOTYPE — Viva-Piñata-style garden game: animal blueprints (round 3).
import * as THREE from 'three'
// Each animal is described once (parts, pivots, colors). Every style renders the same blueprint its own way,
// so the variants are directly comparable.

export type V3 = [number, number, number]
/** blob: rounded body part · limb: long part along y · cone: tapers to its top · eye (sits on a surface, facing +z) */
export type Shape = 'blob' | 'limb' | 'cone' | 'eye'
/**
 * d = full size (w, h, l). `stripe` marks the parts that carry the animal's pattern.
 * `decal` parts are painted-on details for the Cubo style; the piñata style draws its pattern instead.
 */
export type Part = { s: Shape; p: V3; d: V3; r?: V3; c: string; stripe?: boolean; decal?: boolean }
/** How the piñata style decorates patterned parts. */
export type Pattern = { kind: 'bands' } | { kind: 'spots'; size: number; density: number; rosette?: boolean } | { kind: 'none' }
export type GroupName = 'body' | 'head' | 'tail' | 'legFL' | 'legFR' | 'legBL' | 'legBR' | 'wingL' | 'wingR'
export type Group = { at: V3; parts: Part[]; rot?: V3 }
/** body plan — decides the walk cycle */
export type Kind = 'quad' | 'bird' | 'axolotl' | 'hopper' | 'flyer'

export type Blueprint = {
  key: string
  name: string
  kind: Kind
  /** second color, used by the pattern */
  accent: string
  pattern: Pattern
  /** step-rate multiplier (a tortoise plods) */
  pace?: number
  /** flyers hover this high */
  hover?: number
  /** wingbeats per step: a hummingbird buzzes, a butterfly flutters */
  flap?: number
  groups: Partial<Record<GroupName, Group>>
}

const mirror = (p: Part): Part[] => [p, { ...p, p: [-p.p[0], p.p[1], p.p[2]], r: p.r ? [p.r[0], -p.r[1], -p.r[2]] : undefined }]

/**
 * A leg on a hip pivot. The haunch (thigh/shoulder) sits inside the body and turns with the leg,
 * so the joint never shows — that's what makes legs look attached instead of glued on.
 */
function leg(at: V3, len: number, thin: number, c: string, foot: string, footD?: V3, haunch = c): Group {
  const thick = thin * 1.45
  footD ??= [thick * 1.3, thick * 0.9, thick * 1.6]
  return {
    at,
    parts: [
      { s: 'blob', p: [0, -thick * 0.25, 0], d: [thick * 1.4, thick * 2, thick * 1.7], c: haunch },
      { s: 'limb', p: [0, -len / 2, 0], d: [thick, len, thick], c },
      { s: 'blob', p: [0, -len + footD[1] / 2, footD[2] * 0.15], d: footD, c: foot },
    ],
  }
}

function quadLegs(hipY: number, len: number, thick: number, x: number, zf: number, zb: number, c: string, foot: string, haunch = c) {
  return {
    legFL: leg([x, hipY, zf], len, thick, c, foot, undefined, haunch),
    legFR: leg([-x, hipY, zf], len, thick, c, foot, undefined, haunch),
    legBL: leg([x, hipY, zb], len, thick, c, foot, undefined, haunch),
    legBR: leg([-x, hipY, zb], len, thick, c, foot, undefined, haunch),
  }
}

const Y = new THREE.Vector3(0, 1, 0)
/** A limb or cone starting at `root` and pointing along `dir` (for the +x side; mirror for the other). */
function stalk(s: 'limb' | 'cone', root: V3, dir: V3, len: number, thick: number, c: string): Part {
  const v = new THREE.Vector3(...dir).normalize()
  const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, v))
  return { s, p: [root[0] + v.x * len * 0.5, root[1] + v.y * len * 0.5, root[2] + v.z * len * 0.5], d: [thick, len, thick], r: [e.x, e.y, e.z], c }
}

/** Axolotl leg: short, splayed out sideways (the walk cycle holds it at SPLAY), hand flat on the ground with fingers. */
export const AXO_SPLAY = 0.65
function axoLeg(at: V3, side: 1 | -1, c: string, hand: string): Group {
  const a = -side * AXO_SPLAY // counter-rotate the hand so it lies flat
  const hp: V3 = [0, -0.19, 0.015]
  return {
    at,
    parts: [
      { s: 'blob', p: [0, -0.015, 0], d: [0.07, 0.07, 0.07], c },
      { s: 'limb', p: [0, -0.095, 0], d: [0.05, 0.19, 0.05], c },
      { s: 'blob', p: hp, d: [0.085, 0.025, 0.075], r: [0, 0, a], c: hand },
      ...[-1, 0, 1].map((f): Part => ({
        s: 'blob',
        p: [hp[0] + f * 0.028 * Math.cos(a), hp[1] + f * 0.028 * Math.sin(a), hp[2] + 0.05 - Math.abs(f) * 0.012],
        d: [0.018, 0.018, 0.045],
        r: [0, f * 0.35, a],
        c: hand,
      })),
    ],
  }
}

// ── palette ────────────────────────────────────────────────────────────────
const ink = '#1a0a1f'
const bone = '#fbeef3'
const rosa = '#e4007c'
const jaguar = '#f7c51e'
const bermellon = '#f2441d'
const turquesa = '#1fb5a8'

export const burro: Blueprint = {
  key: 'burro',
  name: 'Burro',
  kind: 'quad',
  accent: rosa,
  pattern: { kind: 'bands' },
  groups: {
    body: {
      at: [0, 0, 0],
      parts: [
        { s: 'blob', p: [0, 0.66, 0], d: [0.48, 0.42, 0.84], c: '#b3a3c9', stripe: true },
        { s: 'blob', p: [0, 0.58, 0.03], d: [0.38, 0.26, 0.64], c: '#e4dcef' },
        { s: 'blob', p: [0, 0.87, -0.02], d: [0.52, 0.06, 0.36], c: rosa },
      ],
    },
    head: {
      at: [0, 0.8, 0.36],
      parts: [
        { s: 'blob', p: [0, 0.1, 0.05], d: [0.24, 0.3, 0.24], r: [-0.4, 0, 0], c: '#b3a3c9' },
        { s: 'blob', p: [0, 0.27, 0.2], d: [0.28, 0.28, 0.36], c: '#b3a3c9', stripe: true },
        { s: 'blob', p: [0, 0.2, 0.4], d: [0.22, 0.2, 0.16], c: '#e4dcef' },
        { s: 'blob', p: [0, 0.23, 0.485], d: [0.12, 0.05, 0.02], c: '#4a3a5a' },
        { s: 'blob', p: [0, 0.3, 0.02], d: [0.07, 0.32, 0.22], c: '#4a3a5a' },
        ...mirror({ s: 'eye', p: [0.141, 0.32, 0.28], d: [0.055, 0.055, 0.055], r: [0, Math.PI / 2, 0], c: ink }),
        ...mirror({ s: 'cone', p: [0.09, 0.53, 0.14], d: [0.09, 0.3, 0.06], r: [0, 0, -0.25], c: '#b3a3c9' }),
      ],
    },
    tail: {
      at: [0, 0.8, -0.42],
      rot: [0.35, 0, 0],
      parts: [
        { s: 'limb', p: [0, -0.14, -0.02], d: [0.045, 0.28, 0.045], c: '#b3a3c9' },
        { s: 'blob', p: [0, -0.31, -0.03], d: [0.11, 0.14, 0.11], c: '#4a3a5a' },
      ],
    },
    ...quadLegs(0.5, 0.5, 0.09, 0.16, 0.3, -0.28, '#b3a3c9', '#4a3a5a'),
  },
}

export const zorro: Blueprint = {
  key: 'zorro',
  name: 'Zorro',
  kind: 'quad',
  accent: jaguar,
  pattern: { kind: 'none' },
  groups: {
    body: {
      at: [0, 0, 0],
      parts: [
        { s: 'blob', p: [0, 0.54, 0], d: [0.36, 0.32, 0.68], c: bermellon },
        { s: 'blob', p: [0, 0.47, 0.07], d: [0.28, 0.2, 0.46], c: bone },
      ],
    },
    head: {
      at: [0, 0.62, 0.34],
      parts: [
        { s: 'blob', p: [0, 0.14, 0.1], d: [0.32, 0.27, 0.28], c: bermellon },
        { s: 'blob', p: [0, 0.07, 0.29], d: [0.15, 0.12, 0.22], c: bone },
        { s: 'blob', p: [0, 0.1, 0.4], d: [0.06, 0.05, 0.05], c: ink },
        ...mirror({ s: 'blob', p: [0.13, 0.06, 0.13], d: [0.1, 0.12, 0.12], c: bone }),
        ...mirror({ s: 'eye', p: [0.08, 0.19, 0.245], d: [0.05, 0.05, 0.05], c: ink }),
        ...mirror({ s: 'cone', p: [0.1, 0.35, 0.06], d: [0.11, 0.2, 0.07], r: [0, 0, -0.2], c: bermellon }),
      ],
    },
    tail: {
      at: [0, 0.58, -0.33],
      rot: [-0.55, 0, 0],
      parts: [
        { s: 'blob', p: [0, 0, -0.22], d: [0.2, 0.2, 0.44], c: bermellon },
        { s: 'blob', p: [0, 0, -0.45], d: [0.15, 0.15, 0.15], c: bone },
      ],
    },
    ...quadLegs(0.4, 0.4, 0.075, 0.13, 0.25, -0.23, '#5a2415', ink, bermellon),
  },
}

export const xolo: Blueprint = {
  key: 'xolo',
  name: 'Xolo',
  kind: 'quad',
  accent: turquesa,
  pattern: { kind: 'none' },
  groups: {
    body: {
      at: [0, 0, 0],
      parts: [
        { s: 'blob', p: [0, 0.6, 0], d: [0.32, 0.3, 0.72], c: '#3d3446' },
        ...mirror({ s: 'blob', p: [0.16, 0.64, 0.08], d: [0.02, 0.1, 0.13], c: rosa }),
        ...mirror({ s: 'blob', p: [0.15, 0.58, -0.16], d: [0.02, 0.08, 0.1], c: rosa }),
      ],
    },
    head: {
      at: [0, 0.7, 0.34],
      parts: [
        { s: 'blob', p: [0, 0.0, 0.0], d: [0.25, 0.08, 0.25], c: turquesa },
        { s: 'blob', p: [0, 0.12, 0.12], d: [0.24, 0.22, 0.3], c: '#3d3446' },
        { s: 'blob', p: [0, 0.07, 0.3], d: [0.13, 0.11, 0.2], c: '#3d3446' },
        { s: 'blob', p: [0, 0.1, 0.41], d: [0.06, 0.05, 0.05], c: ink },
        ...mirror({ s: 'eye', p: [0.075, 0.17, 0.272], d: [0.05, 0.05, 0.05], c: '#f7c51e' }),
        ...mirror({ s: 'cone', p: [0.11, 0.36, 0.08], d: [0.14, 0.3, 0.05], r: [0, 0, -0.35], c: '#3d3446' }),
        ...mirror({ s: 'cone', p: [0.105, 0.34, 0.1], d: [0.08, 0.2, 0.03], r: [0, 0, -0.35], c: rosa }),
      ],
    },
    tail: {
      at: [0, 0.68, -0.36],
      rot: [-0.7, 0, 0],
      parts: [{ s: 'limb', p: [0, 0.14, -0.02], d: [0.04, 0.3, 0.04], c: '#3d3446' }],
    },
    ...quadLegs(0.46, 0.46, 0.065, 0.12, 0.28, -0.26, '#3d3446', '#3d3446'),
  },
}

const AXO = '#f7a8cb'
const GILL = '#e0357f'
export const ajolote: Blueprint = {
  key: 'ajolote',
  name: 'Ajolote',
  kind: 'axolotl',
  accent: '#fcd3e4',
  pattern: { kind: 'spots', size: 0.025, density: 90 },
  groups: {
    body: {
      at: [0, 0, 0],
      parts: [
        { s: 'blob', p: [0, 0.22, 0], d: [0.36, 0.22, 0.72], c: AXO, stripe: true },
        { s: 'blob', p: [0, 0.34, -0.08], d: [0.04, 0.07, 0.56], c: '#f28ab8' },
      ],
    },
    head: {
      at: [0, 0.23, 0.34],
      parts: [
        { s: 'blob', p: [0, 0.02, 0.13], d: [0.46, 0.22, 0.3], c: AXO, stripe: true },
        // eyes sit on top of the head, wide apart — like a real axolotl
        ...mirror({ s: 'eye', p: [0.14, 0.13, 0.2], d: [0.05, 0.05, 0.05], r: [-0.9, 0, 0], c: ink }),
        { s: 'blob', p: [0, -0.02, 0.284], d: [0.16, 0.018, 0.012], c: ink },
        // three feathery gills per side, rooted at the back corners of the head, sweeping back
        ...mirror(stalk('cone', [0.19, 0.09, 0.0], [0.35, 0.6, -0.75], 0.26, 0.075, GILL)),
        ...mirror(stalk('cone', [0.21, 0.03, 0.0], [0.6, 0.1, -0.8], 0.28, 0.075, GILL)),
        ...mirror(stalk('cone', [0.2, -0.03, 0.0], [0.55, -0.3, -0.8], 0.24, 0.075, GILL)),
      ],
    },
    tail: {
      at: [0, 0.22, -0.34],
      parts: [{ s: 'blob', p: [0, 0.03, -0.28], d: [0.06, 0.28, 0.6], c: AXO, stripe: true }],
    },
    legFL: axoLeg([0.15, 0.17, 0.2], 1, AXO, '#f28ab8'),
    legFR: axoLeg([-0.15, 0.17, 0.2], -1, AXO, '#f28ab8'),
    legBL: axoLeg([0.15, 0.17, -0.2], 1, AXO, '#f28ab8'),
    legBR: axoLeg([-0.15, 0.17, -0.2], -1, AXO, '#f28ab8'),
  },
}

export const gallo: Blueprint = {
  key: 'gallo',
  name: 'Gallo',
  kind: 'bird',
  accent: jaguar,
  pattern: { kind: 'bands' },
  groups: {
    body: {
      at: [0, 0, 0],
      parts: [
        { s: 'blob', p: [0, 0.64, 0], d: [0.36, 0.38, 0.48], r: [-0.2, 0, 0], c: bermellon, stripe: true },
        { s: 'blob', p: [0, 0.6, 0.15], d: [0.28, 0.3, 0.26], c: '#b8300f' },
      ],
    },
    wingL: { at: [0.18, 0.72, 0], parts: [{ s: 'blob', p: [0.02, -0.06, -0.05], d: [0.08, 0.26, 0.36], c: jaguar, stripe: true }] },
    wingR: { at: [-0.18, 0.72, 0], parts: [{ s: 'blob', p: [-0.02, -0.06, -0.05], d: [0.08, 0.26, 0.36], c: jaguar, stripe: true }] },
    head: {
      at: [0, 0.84, 0.17],
      parts: [
        { s: 'blob', p: [0, 0.08, 0.02], d: [0.17, 0.26, 0.17], c: jaguar },
        { s: 'blob', p: [0, 0.25, 0.06], d: [0.2, 0.2, 0.21], c: bermellon },
        { s: 'cone', p: [0, 0.23, 0.2], d: [0.07, 0.12, 0.06], r: [Math.PI / 2, 0, 0], c: jaguar },
        { s: 'blob', p: [0, 0.14, 0.15], d: [0.05, 0.11, 0.05], c: '#e8163c' },
        ...[-0.05, 0.02, 0.09].map((z, i): Part => ({ s: 'blob', p: [0, 0.38 + (i === 1 ? 0.02 : 0), z], d: [0.04, 0.11, 0.08], c: '#e8163c' })),
        ...mirror({ s: 'eye', p: [0.101, 0.28, 0.1], d: [0.045, 0.045, 0.045], r: [0, Math.PI / 2, 0], c: ink }),
      ],
    },
    tail: {
      at: [0, 0.74, -0.2],
      rot: [-0.5, 0, 0],
      parts: [-0.5, -0.17, 0.17, 0.5].map((a, i) => ({ s: 'limb' as const, p: [Math.sin(a) * 0.14, 0.2, -0.02 * i] as V3, d: [0.05, 0.42, 0.11] as V3, r: [0, 0, -a] as V3, c: i % 2 ? '#1a6b64' : '#2b0b3a' })),
    },
    legFL: leg([0.1, 0.44, 0.02], 0.44, 0.04, jaguar, jaguar, [0.12, 0.03, 0.18], bermellon),
    legFR: leg([-0.1, 0.44, 0.02], 0.44, 0.04, jaguar, jaguar, [0.12, 0.03, 0.18], bermellon),
  },
}

// ── round 2 ────────────────────────────────────────────────────────────────

const JAG = '#e8a91c'
export const jaguarBp: Blueprint = {
  key: 'jaguar',
  name: 'Jaguar',
  kind: 'quad',
  accent: ink,
  pattern: { kind: 'spots', size: 0.075, density: 26, rosette: true },
  groups: {
    body: {
      at: [0, 0, 0],
      parts: [
        { s: 'blob', p: [0, 0.56, 0], d: [0.38, 0.32, 0.76], c: JAG, stripe: true },
        { s: 'blob', p: [0, 0.48, 0.04], d: [0.3, 0.2, 0.54], c: '#fbe7c0' },
        // rosettes
        ...mirror({ s: 'blob', p: [0.19, 0.6, 0.12], d: [0.02, 0.08, 0.08], c: ink, decal: true }),
        ...mirror({ s: 'blob', p: [0.19, 0.55, -0.1], d: [0.02, 0.07, 0.07], c: ink, decal: true }),
        ...mirror({ s: 'blob', p: [0.15, 0.68, -0.02], d: [0.02, 0.06, 0.06], c: ink, decal: true }),
        { s: 'blob', p: [0, 0.72, 0.18], d: [0.07, 0.02, 0.07], c: ink, decal: true },
        { s: 'blob', p: [0, 0.72, -0.14], d: [0.08, 0.02, 0.08], c: ink, decal: true },
      ],
    },
    head: {
      at: [0, 0.64, 0.38],
      parts: [
        { s: 'blob', p: [0, 0.12, 0.1], d: [0.34, 0.29, 0.28], c: JAG, stripe: true },
        { s: 'blob', p: [0, 0.05, 0.26], d: [0.19, 0.13, 0.12], c: '#fbe7c0' },
        { s: 'blob', p: [0, 0.1, 0.325], d: [0.08, 0.05, 0.03], c: rosa },
        ...mirror({ s: 'eye', p: [0.085, 0.17, 0.245], d: [0.055, 0.055, 0.055], c: '#2f7d3a' }),
        ...mirror({ s: 'blob', p: [0.13, 0.28, 0.07], d: [0.1, 0.1, 0.05], c: JAG }),
        ...mirror({ s: 'blob', p: [0.13, 0.28, 0.1], d: [0.05, 0.05, 0.01], c: ink, decal: true }),
      ],
    },
    tail: {
      at: [0, 0.62, -0.38],
      rot: [-1.0, 0, 0],
      parts: [
        { s: 'limb', p: [0, 0.2, -0.02], d: [0.07, 0.42, 0.07], c: JAG, stripe: true },
        { s: 'blob', p: [0, 0.42, -0.02], d: [0.09, 0.1, 0.09], c: ink },
      ],
    },
    ...quadLegs(0.42, 0.42, 0.085, 0.14, 0.27, -0.26, JAG, '#fbe7c0'),
  },
}

const CREAM = '#efe4d6'
export const conejo: Blueprint = {
  key: 'conejo',
  name: 'Conejo',
  kind: 'hopper',
  accent: rosa,
  pattern: { kind: 'none' },
  groups: {
    body: {
      at: [0, 0, 0],
      parts: [
        { s: 'blob', p: [0, 0.34, -0.02], d: [0.36, 0.34, 0.46], c: CREAM },
        { s: 'blob', p: [0, 0.3, 0.1], d: [0.26, 0.24, 0.24], c: bone },
      ],
    },
    head: {
      at: [0, 0.48, 0.2],
      parts: [
        { s: 'blob', p: [0, 0.1, 0.08], d: [0.28, 0.25, 0.25], c: CREAM },
        { s: 'blob', p: [0, 0.05, 0.205], d: [0.06, 0.04, 0.02], c: rosa },
        ...mirror({ s: 'blob', p: [0.06, 0.02, 0.19], d: [0.08, 0.07, 0.05], c: bone }),
        ...mirror({ s: 'eye', p: [0.1, 0.15, 0.19], d: [0.05, 0.05, 0.05], c: ink }),
        ...mirror({ s: 'limb', p: [0.07, 0.38, 0.03], d: [0.08, 0.34, 0.04], r: [0.1, 0, -0.12], c: CREAM }),
        ...mirror({ s: 'limb', p: [0.07, 0.38, 0.052], d: [0.04, 0.26, 0.01], r: [0.1, 0, -0.12], c: '#f6a6c6' }),
      ],
    },
    tail: { at: [0, 0.4, -0.25], parts: [{ s: 'blob', p: [0, 0, -0.02], d: [0.13, 0.13, 0.11], c: bone }] },
    legFL: leg([0.09, 0.24, 0.14], 0.22, 0.05, CREAM, bone),
    legFR: leg([-0.09, 0.24, 0.14], 0.22, 0.05, CREAM, bone),
    legBL: leg([0.13, 0.26, -0.12], 0.24, 0.07, CREAM, bone, [0.1, 0.06, 0.22]),
    legBR: leg([-0.13, 0.26, -0.12], 0.24, 0.07, CREAM, bone, [0.1, 0.06, 0.22]),
  },
}

const SHELL = '#2f7d3a'
const SKIN = '#8bbf5a'
export const tortuga: Blueprint = {
  key: 'tortuga',
  name: 'Tortuga',
  kind: 'quad',
  pace: 0.45,
  accent: '#79c262',
  pattern: { kind: 'spots', size: 0.085, density: 22 },
  groups: {
    body: {
      at: [0, 0, 0],
      parts: [
        { s: 'blob', p: [0, 0.38, 0], d: [0.6, 0.34, 0.7], c: SHELL, stripe: true },
        { s: 'blob', p: [0, 0.27, 0], d: [0.66, 0.1, 0.76], c: '#c9a15a' },
        { s: 'blob', p: [0, 0.54, 0], d: [0.2, 0.05, 0.22], c: '#5aa04a', decal: true },
        ...mirror({ s: 'blob', p: [0.16, 0.5, 0.13], d: [0.14, 0.05, 0.14], c: '#5aa04a', decal: true }),
        ...mirror({ s: 'blob', p: [0.16, 0.5, -0.13], d: [0.14, 0.05, 0.14], c: '#5aa04a', decal: true }),
      ],
    },
    head: {
      at: [0, 0.3, 0.38],
      parts: [
        { s: 'blob', p: [0, 0.02, 0.02], d: [0.13, 0.12, 0.16], c: SKIN },
        { s: 'blob', p: [0, 0.07, 0.13], d: [0.18, 0.16, 0.18], c: SKIN },
        ...mirror({ s: 'eye', p: [0.07, 0.11, 0.21], d: [0.045, 0.045, 0.045], c: ink }),
        { s: 'blob', p: [0, 0.03, 0.223], d: [0.08, 0.012, 0.01], c: ink },
      ],
    },
    tail: { at: [0, 0.3, -0.38], rot: [-0.3, 0, 0], parts: [{ s: 'cone', p: [0, 0, -0.06], d: [0.06, 0.12, 0.05], r: [-Math.PI / 2, 0, 0], c: SKIN }] },
    ...quadLegs(0.26, 0.2, 0.08, 0.23, 0.22, -0.22, SKIN, SKIN),
  },
}

const OWL = '#8a5a3c'
export const tecolote: Blueprint = {
  key: 'tecolote',
  name: 'Tecolote',
  kind: 'bird',
  accent: '#f3e3c3',
  pattern: { kind: 'spots', size: 0.022, density: 150 },
  groups: {
    body: {
      at: [0, 0, 0],
      parts: [
        { s: 'blob', p: [0, 0.46, 0], d: [0.42, 0.5, 0.38], c: OWL, stripe: true },
        { s: 'blob', p: [0, 0.44, 0.1], d: [0.3, 0.38, 0.22], c: '#e8d2b0' },
      ],
    },
    wingL: { at: [0.2, 0.56, 0], parts: [{ s: 'blob', p: [0.02, -0.1, -0.02], d: [0.08, 0.36, 0.3], c: '#6b4129', stripe: true }] },
    wingR: { at: [-0.2, 0.56, 0], parts: [{ s: 'blob', p: [-0.02, -0.1, -0.02], d: [0.08, 0.36, 0.3], c: '#6b4129', stripe: true }] },
    head: {
      at: [0, 0.72, 0.02],
      parts: [
        { s: 'blob', p: [0, 0.14, 0], d: [0.44, 0.34, 0.36], c: OWL, stripe: true },
        { s: 'blob', p: [0, 0.13, 0.165], d: [0.4, 0.26, 0.04], c: '#f3e3c3' },
        ...mirror({ s: 'eye', p: [0.1, 0.15, 0.187], d: [0.07, 0.07, 0.07], c: '#f7a01e' }),
        { s: 'cone', p: [0, 0.07, 0.195], d: [0.05, 0.08, 0.04], r: [Math.PI, 0, 0], c: jaguar },
        ...mirror({ s: 'cone', p: [0.15, 0.35, 0], d: [0.08, 0.15, 0.05], r: [0, 0, -0.35], c: '#6b4129' }),
      ],
    },
    tail: { at: [0, 0.3, -0.18], rot: [0.6, 0, 0], parts: [{ s: 'blob', p: [0, -0.04, -0.04], d: [0.2, 0.14, 0.06], c: '#6b4129' }] },
    legFL: leg([0.1, 0.22, 0.04], 0.2, 0.05, jaguar, jaguar, [0.12, 0.03, 0.14], OWL),
    legFR: leg([-0.1, 0.22, 0.04], 0.2, 0.05, jaguar, jaguar, [0.12, 0.03, 0.14], OWL),
  },
}

const HUM = '#1fb58a'
export const colibri: Blueprint = {
  key: 'colibri',
  name: 'Colibrí',
  kind: 'flyer',
  hover: 1.1,
  flap: 7,
  accent: '#7a2bd6',
  pattern: { kind: 'bands' },
  groups: {
    body: {
      at: [0, 0, 0],
      parts: [
        { s: 'blob', p: [0, 0, 0], d: [0.16, 0.16, 0.32], c: HUM, stripe: true },
        { s: 'blob', p: [0, -0.03, 0.06], d: [0.12, 0.1, 0.18], c: bone },
      ],
    },
    head: {
      at: [0, 0.04, 0.15],
      parts: [
        { s: 'blob', p: [0, 0.03, 0.04], d: [0.14, 0.13, 0.14], c: HUM },
        { s: 'blob', p: [0, -0.02, 0.07], d: [0.09, 0.06, 0.06], c: bermellon },
        { s: 'limb', p: [0, 0.03, 0.2], d: [0.022, 0.2, 0.022], r: [Math.PI / 2, 0, 0], c: ink },
        ...mirror({ s: 'eye', p: [0.071, 0.05, 0.07], d: [0.035, 0.035, 0.035], r: [0, Math.PI / 2, 0], c: ink }),
      ],
    },
    wingL: { at: [0.07, 0.05, 0.02], parts: [{ s: 'blob', p: [0.12, 0, 0], d: [0.24, 0.02, 0.1], c: '#5fd6c0' }] },
    wingR: { at: [-0.07, 0.05, 0.02], parts: [{ s: 'blob', p: [-0.12, 0, 0], d: [0.24, 0.02, 0.1], c: '#5fd6c0' }] },
    tail: { at: [0, 0, -0.15], parts: [{ s: 'cone', p: [0, 0, -0.07], d: [0.1, 0.14, 0.03], r: [-Math.PI / 2, 0, 0], c: '#136b58' }] },
  },
}

const MONARCH = '#f28c1e'
function monarchWing(side: 1 | -1): Group {
  return {
    at: [side * 0.025, 0, 0],
    parts: [
      { s: 'blob', p: [side * 0.17, 0, 0.06], d: [0.3, 0.02, 0.22], c: MONARCH, stripe: true },
      { s: 'blob', p: [side * 0.13, -0.004, -0.09], d: [0.22, 0.02, 0.16], c: MONARCH, stripe: true },
      { s: 'blob', p: [side * 0.3, 0.004, 0.1], d: [0.05, 0.021, 0.05], c: bone },
      { s: 'blob', p: [side * 0.2, 0.004, -0.13], d: [0.04, 0.021, 0.04], c: bone },
    ],
  }
}
export const mariposa: Blueprint = {
  key: 'mariposa',
  name: 'Monarca',
  kind: 'flyer',
  hover: 1.3,
  flap: 1.1,
  accent: ink,
  pattern: { kind: 'bands' },
  groups: {
    body: { at: [0, 0, 0], parts: [{ s: 'limb', p: [0, 0, 0], d: [0.045, 0.3, 0.045], r: [Math.PI / 2, 0, 0], c: ink }] },
    head: {
      at: [0, 0, 0.16],
      parts: [
        { s: 'blob', p: [0, 0, 0.02], d: [0.07, 0.07, 0.07], c: ink },
        ...mirror({ s: 'limb', p: [0.035, 0.09, 0.06], d: [0.012, 0.18, 0.012], r: [0.6, 0, -0.35], c: ink }),
      ],
    },
    wingL: monarchWing(1),
    wingR: monarchWing(-1),
  },
}

export const animals = [burro, zorro, xolo, ajolote, gallo, jaguarBp, conejo, tortuga, tecolote, colibri, mariposa]
