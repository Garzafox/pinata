// PROTOTYPE — the park's night light (docs/superpowers/specs/2026-10-11-park-night-lighting-design.md): what a light is,
// and the maths that the CPU painter (paintLights, here), the shaders (./material.ts NOCHE_GLSL, line for line) and the
// tests share: a light's pool on level ground (three's own point-light falloff, so a real light can stand in for its
// painted pool exactly), the dusk cascade (the park lights up from the Santa Lucía arrival outward), and the hand-over
// from painted to real. No imports, so node's tests load it as it is.

export type ParkLightKind = 'path' | 'edge' | 'string' | 'up'

export interface ParkLight {
  kind: ParkLightKind
  x: number
  z: number
  /** the ground's height at its foot (m) */
  y: number
  /** the light's height over that ground (m): the globe, the marker's cap, the crown's middle, the spot */
  h: number
  /** how far it reaches over the ground (m, level) */
  radius: number
  color: number
  /** the uNight it switches on at (nocheOn) */
  on: number
  /** the tree it lights (string, up): its index in park.trees / 4 */
  tree?: number
}

/** a path lamp's globe over the ground, and its pool's reach (m) */
export const LAMP_H = 4.5
export const LAMP_R = 9
/** an edge marker's cap, and its pool (m) */
export const EDGE_H = 0.5
export const EDGE_R = 2.5
/** the light map's full scale: a byte of 255 is this much light */
export const MAP_MAX = 2
/** the real lights near the gardener (desktop) */
export const POOL = 6
/** the cascade: uNight `start` at the Santa Lucía arrival, start + span `reach` m out */
export const CASCADE = { x: -310, z: 670, start: 0.25, span: 0.2, reach: 2000 } as const
/** each kind's strength: 1 lights paper its own colour, at the light's full pool */
export const STRENGTH = { path: 0.9, edge: 0.6, up: 1.1, string: 0.25 }
/** the colours in the photo look (LED white, warm markers and bulbs) and the storybook's softer white */
export const COLOR = { path: 0xe8f0ff, edge: 0xffcf8a, string: 0xffd9a0, up: 0xfff1d6 }
export const COLOR_STORY = { path: 0xfff0d8 }

export const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export const nocheOn = (x: number, z: number) => CASCADE.start + CASCADE.span * Math.min(1, Math.hypot(x - CASCADE.x, z - CASCADE.z) / CASCADE.reach)

/** how far on a light is (0–1) as the night deepens past its `on` */
export const nocheGate = (night: number, on: number) => smoothstep(on, on + 0.04, night)

/** a light h m up: its light on level ground d m off (level), out to `radius`: three's point light (decay 2, cut off
 * where the pool ends, in 3D) times the cosine onto the ground, scaled to 1 right under it */
export function pool(d: number, h: number, radius: number) {
  const r3 = Math.max(Math.hypot(d, h), 1e-3)
  const R = Math.hypot(radius, h)
  const x = Math.min(1, Math.max(0, 1 - (r3 / R) ** 4))
  const x0 = 1 - (h / R) ** 4
  return (((x * x * (h / r3)) / (r3 * r3)) * h * h) / (x0 * x0)
}

/** the PointLight intensity (decay 2, distance pointDistance) whose diffuse light on level ground is k × pool: three's
 * Lambert is albedo / π × intensity × window / d² × the cosine */
export function pointIntensity(k: number, h: number, radius: number) {
  const R = Math.hypot(radius, h)
  const x0 = 1 - (h / R) ** 4
  return (Math.PI * k * h * h) / (x0 * x0)
}
export const pointDistance = (h: number, radius: number) => Math.hypot(radius, h)

/** a soft disc: 1 inside 30% of r, 0 past r (the uplights' spots, the string trees' glow) */
export const disc = (d: number, r: number) => 1 - smoothstep(0.3 * r, r, d)

export interface LightGrid {
  x0: number
  z0: number
  cell: number
  w: number
  h: number
}

const CHANNEL: Record<ParkLightKind, number> = { path: 0, edge: 1, up: 2, string: 3 }

/** every light into RGBA bytes over the grid (R the path lamps' pools, G the edge markers', B the uplights' spots, A the
 * string trees' glow; MAP_MAX is 255), the outermost texels left at 0 so a sample past the map reads no light */
export function paintLights(lights: readonly ParkLight[], g: LightGrid): Uint8Array {
  const acc = new Float32Array(g.w * g.h * 4)
  for (const l of lights) {
    const ch = CHANNEL[l.kind]
    const i0 = Math.max(1, Math.floor((l.x - l.radius - g.x0) / g.cell))
    const i1 = Math.min(g.w - 2, Math.ceil((l.x + l.radius - g.x0) / g.cell))
    const j0 = Math.max(1, Math.floor((l.z - l.radius - g.z0) / g.cell))
    const j1 = Math.min(g.h - 2, Math.ceil((l.z + l.radius - g.z0) / g.cell))
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const d = Math.hypot(g.x0 + (i + 0.5) * g.cell - l.x, g.z0 + (j + 0.5) * g.cell - l.z)
        if (d > l.radius) continue
        acc[(j * g.w + i) * 4 + ch]! += ch <= 1 ? pool(d, l.h, l.radius) : disc(d, l.radius)
      }
  }
  const out = new Uint8Array(acc.length)
  for (let k = 0; k < acc.length; k++) out[k] = Math.round(Math.min(1, acc[k]! / MAP_MAX) * 255)
  return out
}

/** a channel at (x, z), bilinear between texel centres as the GPU samples it (outside the grid: 0) */
export function sampleLights(bytes: Uint8Array, g: LightGrid, x: number, z: number, ch: number) {
  const u = (x - g.x0) / g.cell - 0.5
  const v = (z - g.z0) / g.cell - 0.5
  const i = Math.floor(u)
  const j = Math.floor(v)
  const fu = u - i
  const fv = v - j
  const at = (a: number, b: number) => (a < 0 || b < 0 || a >= g.w || b >= g.h ? 0 : (bytes[(b * g.w + a) * 4 + ch]! / 255) * MAP_MAX)
  return (at(i, j) * (1 - fu) + at(i + 1, j) * fu) * (1 - fv) + (at(i, j + 1) * (1 - fu) + at(i + 1, j + 1) * fu) * fv
}

export interface Pooled {
  x: number
  z: number
  radius: number
  weight: number
}

/** the white light the shaders take at (x, z): the map's path pools less each pooled lamp's own (by its weight), so
 * painted + real stays what the painted alone was. Not clamped: near a lamp's foot the 2 m map's bilinear sample falls
 * short of the analytic pool (by up to ~0.1), so this goes a little negative there, and the real light makes it back
 * exactly (the shaders clamp only their total) */
export function handedWhite(painted: number, x: number, z: number, pooled: readonly Pooled[]) {
  let w = painted
  for (const p of pooled) if (p.weight > 0) w -= p.weight * pool(Math.hypot(x - p.x, z - p.z), LAMP_H, p.radius)
  return w
}
