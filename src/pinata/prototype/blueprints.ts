// PROTOTYPE — Viva-Piñata-style garden game: animal blueprints.
// Each animal is described once (parts, pivots, colors). Every style renders the same blueprint its own way,
// so the three variants are directly comparable.

export type V3 = [number, number, number]
/** blob: rounded body part · limb: long part along y · cone: tapers to its top · eye */
export type Shape = 'blob' | 'limb' | 'cone' | 'eye'
/** d = full size (w, h, l). `stripe` marks the parts that carry the animal's pattern. */
export type Part = { s: Shape; p: V3; d: V3; r?: V3; c: string; stripe?: boolean }
export type GroupName = 'body' | 'head' | 'tail' | 'legFL' | 'legFR' | 'legBL' | 'legBR' | 'wingL' | 'wingR'
export type Group = { at: V3; parts: Part[]; rot?: V3 }
export type Kind = 'quad' | 'bird' | 'axolotl'

export type Blueprint = {
  key: string
  name: string
  kind: Kind
  /** second color: piñata stripes, alebrije patterns */
  accent: string
  groups: Partial<Record<GroupName, Group>>
}

const mirror = (p: Part): Part[] => [p, { ...p, p: [-p.p[0], p.p[1], p.p[2]], r: p.r ? [p.r[0], -p.r[1], -p.r[2]] : undefined }]

/** A leg hanging from its hip pivot, with a foot/hoof at the bottom. */
function leg(at: V3, len: number, thin: number, c: string, foot: string, footD?: V3): Group {
  const thick = thin * 1.45 // chubby, Viva-Piñata legs
  footD ??= [thick * 1.3, thick, thick * 1.6]
  return {
    at,
    parts: [
      { s: 'limb', p: [0, -len / 2, 0], d: [thick, len, thick], c },
      { s: 'blob', p: [0, -len + footD[1] / 2, footD[2] * 0.15], d: footD, c: foot },
    ],
  }
}

function quadLegs(hipY: number, len: number, thick: number, x: number, zf: number, zb: number, c: string, foot: string) {
  return {
    legFL: leg([x, hipY, zf], len, thick, c, foot),
    legFR: leg([-x, hipY, zf], len, thick, c, foot),
    legBL: leg([x, hipY, zb], len, thick, c, foot),
    legBR: leg([-x, hipY, zb], len, thick, c, foot),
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
  groups: {
    body: {
      at: [0, 0, 0],
      parts: [
        { s: 'blob', p: [0, 0.8, 0], d: [0.46, 0.42, 0.86], c: '#b3a3c9', stripe: true },
        { s: 'blob', p: [0, 0.72, 0.03], d: [0.36, 0.26, 0.64], c: '#e4dcef' },
        { s: 'blob', p: [0, 1.0, -0.02], d: [0.5, 0.06, 0.36], c: rosa },
      ],
    },
    head: {
      at: [0, 0.96, 0.4],
      rot: [-0.15, 0, 0],
      parts: [
        { s: 'blob', p: [0, 0.14, 0.06], d: [0.22, 0.38, 0.24], r: [-0.45, 0, 0], c: '#b3a3c9' },
        { s: 'blob', p: [0, 0.36, 0.24], d: [0.26, 0.28, 0.36], c: '#b3a3c9', stripe: true },
        { s: 'blob', p: [0, 0.29, 0.43], d: [0.21, 0.19, 0.18], c: '#e4dcef' },
        { s: 'blob', p: [0, 0.34, 0.06], d: [0.07, 0.3, 0.22], c: '#4a3a5a' },
        ...mirror({ s: 'eye', p: [0.12, 0.42, 0.33], d: [0.05, 0.05, 0.05], c: ink }),
        ...mirror({ s: 'cone', p: [0.08, 0.6, 0.18], d: [0.08, 0.32, 0.06], r: [0, 0, -0.22], c: '#b3a3c9' }),
      ],
    },
    tail: {
      at: [0, 0.92, -0.42],
      rot: [0.35, 0, 0],
      parts: [
        { s: 'limb', p: [0, -0.15, -0.02], d: [0.04, 0.3, 0.04], c: '#b3a3c9' },
        { s: 'blob', p: [0, -0.33, -0.03], d: [0.1, 0.14, 0.1], c: '#4a3a5a' },
      ],
    },
    ...quadLegs(0.62, 0.62, 0.09, 0.17, 0.32, -0.3, '#b3a3c9', '#4a3a5a'),
  },
}

export const zorro: Blueprint = {
  key: 'zorro',
  name: 'Zorro',
  kind: 'quad',
  accent: jaguar,
  groups: {
    body: {
      at: [0, 0, 0],
      parts: [
        { s: 'blob', p: [0, 0.58, 0], d: [0.34, 0.3, 0.68], c: bermellon, stripe: true },
        { s: 'blob', p: [0, 0.52, 0.07], d: [0.26, 0.2, 0.46], c: bone },
      ],
    },
    head: {
      at: [0, 0.66, 0.34],
      parts: [
        { s: 'blob', p: [0, 0.14, 0.1], d: [0.32, 0.27, 0.28], c: bermellon, stripe: true },
        { s: 'blob', p: [0, 0.07, 0.29], d: [0.15, 0.12, 0.22], c: bone },
        { s: 'blob', p: [0, 0.1, 0.4], d: [0.06, 0.05, 0.05], c: ink },
        ...mirror({ s: 'blob', p: [0.13, 0.06, 0.13], d: [0.1, 0.12, 0.12], c: bone }),
        ...mirror({ s: 'eye', p: [0.08, 0.19, 0.23], d: [0.05, 0.05, 0.05], c: ink }),
        ...mirror({ s: 'cone', p: [0.1, 0.35, 0.06], d: [0.11, 0.2, 0.07], r: [0, 0, -0.2], c: bermellon }),
      ],
    },
    tail: {
      at: [0, 0.62, -0.33],
      rot: [-0.55, 0, 0],
      parts: [
        { s: 'blob', p: [0, 0, -0.22], d: [0.2, 0.2, 0.44], c: bermellon, stripe: true },
        { s: 'blob', p: [0, 0, -0.45], d: [0.15, 0.15, 0.15], c: bone },
      ],
    },
    ...quadLegs(0.44, 0.44, 0.07, 0.13, 0.26, -0.24, '#5a2415', ink),
  },
}

export const xolo: Blueprint = {
  key: 'xolo',
  name: 'Xolo',
  kind: 'quad',
  accent: turquesa,
  groups: {
    body: {
      at: [0, 0, 0],
      parts: [
        { s: 'blob', p: [0, 0.64, 0], d: [0.3, 0.3, 0.72], c: '#3d3446', stripe: true },
        ...mirror({ s: 'blob', p: [0.15, 0.68, 0.08], d: [0.02, 0.1, 0.13], c: rosa }),
        ...mirror({ s: 'blob', p: [0.14, 0.62, -0.16], d: [0.02, 0.08, 0.1], c: rosa }),
      ],
    },
    head: {
      at: [0, 0.74, 0.34],
      parts: [
        { s: 'blob', p: [0, 0.0, 0.0], d: [0.24, 0.08, 0.24], c: turquesa },
        { s: 'blob', p: [0, 0.12, 0.12], d: [0.24, 0.22, 0.3], c: '#3d3446' },
        { s: 'blob', p: [0, 0.07, 0.3], d: [0.13, 0.11, 0.2], c: '#3d3446' },
        { s: 'blob', p: [0, 0.1, 0.41], d: [0.06, 0.05, 0.05], c: ink },
        ...mirror({ s: 'eye', p: [0.08, 0.17, 0.25], d: [0.05, 0.05, 0.05], c: ink }),
        ...mirror({ s: 'cone', p: [0.11, 0.36, 0.08], d: [0.14, 0.3, 0.05], r: [0, 0, -0.35], c: '#3d3446' }),
        ...mirror({ s: 'cone', p: [0.105, 0.34, 0.1], d: [0.08, 0.2, 0.03], r: [0, 0, -0.35], c: rosa }),
      ],
    },
    tail: {
      at: [0, 0.72, -0.36],
      rot: [-0.7, 0, 0],
      parts: [{ s: 'limb', p: [0, 0.14, -0.02], d: [0.035, 0.3, 0.035], c: '#3d3446' }],
    },
    ...quadLegs(0.5, 0.5, 0.065, 0.12, 0.28, -0.26, '#3d3446', '#3d3446'),
  },
}

export const ajolote: Blueprint = {
  key: 'ajolote',
  name: 'Ajolote',
  kind: 'axolotl',
  accent: '#c2186b',
  groups: {
    body: {
      at: [0, 0, 0],
      parts: [
        { s: 'blob', p: [0, 0.22, 0], d: [0.36, 0.22, 0.72], c: '#f7a8cb', stripe: true },
        { s: 'blob', p: [0, 0.35, -0.08], d: [0.04, 0.08, 0.56], c: '#f28ab8' },
      ],
    },
    head: {
      at: [0, 0.23, 0.34],
      parts: [
        { s: 'blob', p: [0, 0.03, 0.13], d: [0.46, 0.22, 0.3], c: '#f7a8cb', stripe: true },
        ...mirror({ s: 'eye', p: [0.16, 0.1, 0.24], d: [0.045, 0.045, 0.045], c: ink }),
        { s: 'blob', p: [0, -0.02, 0.28], d: [0.14, 0.015, 0.02], c: ink },
        ...[0, 1, 2].flatMap((i) =>
          mirror({ s: 'cone', p: [0.24, 0.1 + i * 0.07, 0.06 - i * 0.04], d: [0.05, 0.22, 0.04], r: [0, 0, -1.0 - i * 0.25], c: '#e0357f' }),
        ),
      ],
    },
    tail: {
      at: [0, 0.22, -0.34],
      parts: [{ s: 'blob', p: [0, 0.03, -0.28], d: [0.06, 0.28, 0.6], c: '#f7a8cb', stripe: true }],
    },
    legFL: leg([0.16, 0.2, 0.22], 0.2, 0.06, '#f7a8cb', '#f28ab8'),
    legFR: leg([-0.16, 0.2, 0.22], 0.2, 0.06, '#f7a8cb', '#f28ab8'),
    legBL: leg([0.16, 0.2, -0.22], 0.2, 0.06, '#f7a8cb', '#f28ab8'),
    legBR: leg([-0.16, 0.2, -0.22], 0.2, 0.06, '#f7a8cb', '#f28ab8'),
  },
}

export const gallo: Blueprint = {
  key: 'gallo',
  name: 'Gallo',
  kind: 'bird',
  accent: jaguar,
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
        { s: 'blob', p: [0, 0.25, 0.06], d: [0.19, 0.2, 0.21], c: bermellon },
        { s: 'cone', p: [0, 0.23, 0.2], d: [0.07, 0.12, 0.06], r: [Math.PI / 2, 0, 0], c: jaguar },
        { s: 'blob', p: [0, 0.14, 0.15], d: [0.05, 0.11, 0.05], c: '#e8163c' },
        ...[-0.05, 0.02, 0.09].map((z, i): Part => ({ s: 'blob', p: [0, 0.38 + (i === 1 ? 0.02 : 0), z], d: [0.04, 0.11, 0.08], c: '#e8163c' })),
        ...mirror({ s: 'eye', p: [0.08, 0.28, 0.13], d: [0.04, 0.04, 0.04], c: ink }),
      ],
    },
    tail: {
      at: [0, 0.74, -0.2],
      rot: [-0.5, 0, 0],
      parts: [-0.5, -0.17, 0.17, 0.5].map((a, i) => ({ s: 'limb' as const, p: [Math.sin(a) * 0.14, 0.2, -0.02 * i] as V3, d: [0.05, 0.42, 0.11] as V3, r: [0, 0, -a] as V3, c: i % 2 ? '#1a6b64' : '#2b0b3a' })),
    },
    legFL: leg([0.1, 0.44, 0.02], 0.44, 0.04, jaguar, jaguar, [0.12, 0.03, 0.18]),
    legFR: leg([-0.1, 0.44, 0.02], 0.44, 0.04, jaguar, jaguar, [0.12, 0.03, 0.18]),
  },
}

export const animals = [burro, zorro, xolo, ajolote, gallo]
