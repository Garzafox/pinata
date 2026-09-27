// PROTOTYPE — the game-wide sky as a pure function: the time of day (hours, 0–24) and the night look ('photo' …
// 'storybook', or anything between as 0…1) → the sky's state: the key light (the sun by day, the paper moon by night:
// direction, colour, intensity), the ambient and hemisphere light, the sky dome's zenith / horizon / sun-glow colours,
// the background and fog, the moon's and the stars' visibility, a colour multiplier for unlit paper scenery, and a
// `night` factor 0…1. Keyframes, in the paper palette: noon (the jardín's peach), golden hour, dusk, blue hour and
// night; the sun rises ~6:30 and sets ~19:24, and dawn plays the evening's keys backwards. No allocation when an `out`
// state is passed (Cielo reuses one every frame).
import * as THREE from 'three'
import type { NightLook } from './uniforms'

interface Key {
  zenith: string
  horizon: string
  glow: string
  sun: string
  sunI: number
  moon: string
  moonI: number
  amb: string
  ambI: number
  hemiSky: string
  hemiGround: string
  hemiI: number
  shade: string
  night: number
  stars: number
}

/** the day and the golden hour are the same for both looks; only dusk onward differs */
const NOON: Key = {
  zenith: '#f1cab4', horizon: '#f6d9c4', glow: '#fff0dc', sun: '#ffffff', sunI: 2.3, moon: '#ffffff', moonI: 0,
  amb: '#ffffff', ambI: 0.38, hemiSky: '#ffffff', hemiGround: '#ffc8a8', hemiI: 0.6, shade: '#ffffff', night: 0, stars: 0,
}
const GOLDEN: Key = {
  zenith: '#eeb094', horizon: '#f8c28c', glow: '#ffcf80', sun: '#ffb46a', sunI: 2.0, moon: '#ffffff', moonI: 0,
  amb: '#ffe0c4', ambI: 0.34, hemiSky: '#ffe2c2', hemiGround: '#e8a486', hemiI: 0.55, shade: '#f6d2bc', night: 0.05, stars: 0,
}
const DUSK: Key = {
  zenith: '#86729f', horizon: '#ee9a7c', glow: '#ff9462', sun: '#ff8456', sunI: 1.0, moon: '#b0bce8', moonI: 0,
  amb: '#d8aac0', ambI: 0.3, hemiSky: '#c49cc6', hemiGround: '#9a6a7c', hemiI: 0.5, shade: '#c29aae', night: 0.3, stars: 0,
}
const BLUE: Record<NightLook, Key> = {
  photo: {
    zenith: '#1a2a66', horizon: '#56679f', glow: '#8a78ac', sun: '#ff8456', sunI: 0, moon: '#8ea8e2', moonI: 0.34,
    amb: '#4e5ea0', ambI: 0.22, hemiSky: '#4a5a9c', hemiGround: '#262838', hemiI: 0.34, shade: '#4a5088', night: 0.65, stars: 0.35,
  },
  storybook: {
    zenith: '#34498a', horizon: '#7a8ac2', glow: '#a898c8', sun: '#ff8456', sunI: 0, moon: '#b4c4f2', moonI: 0.55,
    amb: '#6878b8', ambI: 0.3, hemiSky: '#7282c4', hemiGround: '#383a58', hemiI: 0.44, shade: '#6c76aa', night: 0.65, stars: 0.25,
  },
}
const NIGHT: Record<NightLook, Key> = {
  photo: {
    zenith: '#050a20', horizon: '#15245a', glow: '#1c2c62', sun: '#ff8456', sunI: 0, moon: '#8ea6de', moonI: 0.3,
    amb: '#34447c', ambI: 0.14, hemiSky: '#28386e', hemiGround: '#0e1018', hemiI: 0.3, shade: '#1e2548', night: 1, stars: 1,
  },
  storybook: {
    zenith: '#1a285a', horizon: '#43558e', glow: '#5868a0', sun: '#ff8456', sunI: 0, moon: '#bccbf6', moonI: 0.8,
    amb: '#5868a8', ambI: 0.34, hemiSky: '#5a6ab0', hemiGround: '#2c2e4c', hemiI: 0.48, shade: '#4a5488', night: 1, stars: 0.7,
  },
}

type Slot = 'noon' | 'golden' | 'dusk' | 'blue' | 'night'
/** the day's timeline: hour → key (dawn is the evening backwards) */
const TIMELINE: [number, Slot][] = [
  [0, 'night'], [5.0, 'night'], [5.8, 'blue'], [6.5, 'dusk'], [7.2, 'golden'], [8.4, 'noon'],
  [17.4, 'noon'], [18.6, 'golden'], [19.4, 'dusk'], [20.3, 'blue'], [21.2, 'night'], [24, 'night'],
]

/** a key, pre-parsed into linear colours */
interface PKey {
  c: Record<'zenith' | 'horizon' | 'glow' | 'sun' | 'moon' | 'amb' | 'hemiSky' | 'hemiGround' | 'shade', THREE.Color>
  n: Record<'sunI' | 'moonI' | 'ambI' | 'hemiI' | 'night' | 'stars', number>
}
const COLOR_KEYS = ['zenith', 'horizon', 'glow', 'sun', 'moon', 'amb', 'hemiSky', 'hemiGround', 'shade'] as const
const NUM_KEYS = ['sunI', 'moonI', 'ambI', 'hemiI', 'night', 'stars'] as const
function parse(k: Key): PKey {
  const c = {} as PKey['c']
  const n = {} as PKey['n']
  for (const key of COLOR_KEYS) c[key] = new THREE.Color(k[key])
  for (const key of NUM_KEYS) n[key] = k[key]
  return { c, n }
}
const KEYS: Record<NightLook, Record<Slot, PKey>> = {
  photo: { noon: parse(NOON), golden: parse(GOLDEN), dusk: parse(DUSK), blue: parse(BLUE.photo), night: parse(NIGHT.photo) },
  storybook: { noon: parse(NOON), golden: parse(GOLDEN), dusk: parse(DUSK), blue: parse(BLUE.storybook), night: parse(NIGHT.storybook) },
}

export interface SkyState {
  hours: number
  /** 0 by day … 1 at night */
  night: number
  /** the stars' and the moon's visibility, 0…1 */
  stars: number
  moon: number
  /** unit vectors toward the sun and the moon */
  sunDir: THREE.Vector3
  moonDir: THREE.Vector3
  /** the one shadow-casting key light: the sun by day, the moon by night (they swap while both are ~dark) */
  lightDir: THREE.Vector3
  lightColor: THREE.Color
  lightIntensity: number
  ambient: THREE.Color
  ambientIntensity: number
  hemiSky: THREE.Color
  hemiGround: THREE.Color
  hemiIntensity: number
  /** the sky dome: straight up, at the horizon, and the glow round the sun */
  zenith: THREE.Color
  horizon: THREE.Color
  glow: THREE.Color
  /** the flat background and the fog (the horizon's colour, so far things melt into it) */
  background: THREE.Color
  fog: THREE.Color
  /** multiplier for unlit paper scenery (the mountains) */
  shade: THREE.Color
}

export function newSkyState(): SkyState {
  const c = () => new THREE.Color()
  return {
    hours: 12, night: 0, stars: 0, moon: 0, sunDir: new THREE.Vector3(), moonDir: new THREE.Vector3(), lightDir: new THREE.Vector3(),
    lightColor: c(), lightIntensity: 0, ambient: c(), ambientIntensity: 0, hemiSky: c(), hemiGround: c(), hemiIntensity: 0,
    zenith: c(), horizon: c(), glow: c(), background: c(), fog: c(), shade: c(),
  }
}

/** where the paper moon hangs: ~13° up in the north-west, over the tower from the plaza */
export const MOON_DIR = new THREE.Vector3(-0.5, 0.22, -0.8).normalize()

const DEG = Math.PI / 180
const smooth = (x: number) => x * x * (3 - 2 * x)
const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const smoothstep = (a: number, b: number, x: number) => smooth(clamp01((x - a) / (b - a)))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** the sun's elevation (degrees) at an hour: up ~6:30, ~50° at 13:00, down ~19:24 */
export function sunElevation(hours: number) {
  return 50 * Math.sin((Math.PI * (hours - 6.5)) / 12.9)
}

/** the sun's bearing in the ground plane (degrees from +x toward +z): east at dawn, the park's usual SE at noon, west at dusk */
function sunAzimuth(hours: number) {
  if (hours <= 12) return lerp(-40, 32, clamp01((hours - 6.5) / 5.5))
  return lerp(32, 175, clamp01((hours - 12) / 7.4))
}

const _a = { c: {} as PKey['c'], n: {} as PKey['n'] }
for (const key of COLOR_KEYS) _a.c[key] = new THREE.Color()
const _b = { c: {} as PKey['c'], n: {} as PKey['n'] }
for (const key of COLOR_KEYS) _b.c[key] = new THREE.Color()

/** the key for one look at an hour, into `out` */
function keyAt(hours: number, look: NightLook, out: PKey) {
  const h = ((hours % 24) + 24) % 24
  let i = 0
  while (i < TIMELINE.length - 2 && TIMELINE[i + 1]![0] <= h) i++
  const [h0, s0] = TIMELINE[i]!
  const [h1, s1] = TIMELINE[i + 1]!
  const t = smooth(clamp01((h - h0) / (h1 - h0)))
  const a = KEYS[look][s0]
  const b = KEYS[look][s1]
  for (const key of COLOR_KEYS) out.c[key].copy(a.c[key]).lerp(b.c[key], t)
  for (const key of NUM_KEYS) out.n[key] = lerp(a.n[key], b.n[key], t)
}

/**
 * The sky at `hours` (0–24) in a night look ('photo' | 'storybook', or 0…1 to blend them), written into `out` (a new
 * state when omitted). Pure: the same inputs always give the same state.
 */
export function skyAt(hours: number, look: NightLook | number, out: SkyState = newSkyState()): SkyState {
  const mix = typeof look === 'number' ? clamp01(look) : look === 'storybook' ? 1 : 0
  keyAt(hours, 'photo', _a)
  if (mix > 0) {
    keyAt(hours, 'storybook', _b)
    for (const key of COLOR_KEYS) _a.c[key].lerp(_b.c[key], mix)
    for (const key of NUM_KEYS) _a.n[key] = lerp(_a.n[key], _b.n[key], mix)
  }
  const k = _a
  out.hours = hours
  out.night = k.n.night
  out.stars = k.n.stars
  out.moon = smoothstep(0.35, 0.8, k.n.night)

  const el = sunElevation(hours) * DEG
  const az = sunAzimuth(hours) * DEG
  out.sunDir.set(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az))
  out.moonDir.copy(MOON_DIR)
  // the sun fades as it sinks and the moon takes over once it's well down; they swap direction while both are ~0
  const elDeg = el / DEG
  const sunW = smoothstep(-1, 5, elDeg)
  const moonW = 1 - smoothstep(-8, -1, elDeg)
  if (elDeg > -1) {
    out.lightDir.copy(out.sunDir)
    out.lightColor.copy(k.c.sun)
    out.lightIntensity = k.n.sunI * sunW
  } else {
    out.lightDir.copy(out.moonDir)
    out.lightColor.copy(k.c.moon)
    out.lightIntensity = k.n.moonI * moonW
  }
  out.ambient.copy(k.c.amb)
  out.ambientIntensity = k.n.ambI
  out.hemiSky.copy(k.c.hemiSky)
  out.hemiGround.copy(k.c.hemiGround)
  out.hemiIntensity = k.n.hemiI
  out.zenith.copy(k.c.zenith)
  out.horizon.copy(k.c.horizon)
  out.glow.copy(k.c.glow)
  out.background.copy(k.c.horizon)
  out.fog.copy(k.c.horizon)
  out.shade.copy(k.c.shade)
  return out
}
