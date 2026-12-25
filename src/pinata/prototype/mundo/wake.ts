import type { Water } from './swim.ts'

export interface WakePoint {
  x: number
  z: number
  halfWidth: number
  alpha: number
}
export type Strip = WakePoint[]

const SAMPLE_SPACING_M = 0.2
export const WAKE_SECONDS = 2.2
export const MAX_SAMPLES = 64
export const RIPPLE_SIDES = 24
const TELEPORT_M = 1.5
const MIN_SWIM_SPEED_M_S = 0.4
const FULL_STRENGTH_SPEED_M_S = 2
const OFFSET_AT_BODY_M = 0.3
const OFFSET_PER_METRE_BEHIND = 0.24
const OFFSET_M_PER_SECOND = 0.1
const HALF_WIDTH_M = 0.075
const MIN_CLEARANCE_SHARE = 0.9
const SHORE_GAP_M = 0.1
const SHORE_FADE_M = 0.35
const LEAVE_SECONDS = 0.4
const RIPPLE_SECONDS = 2.2

interface Sample {
  x: number
  z: number
  distanceSwum: number
  born: number
  speed: number
}

const clamp = (v: number) => Math.min(1, Math.max(0, v))
const handCutNoise = (metre: number) => 0.6 * Math.sin(metre * 5.3) + 0.4 * Math.sin(metre * 12.9 + 2)

function distance(px: number, pz: number, a: Sample, b: Sample) {
  const dx = b.x - a.x
  const dz = b.z - a.z
  const k = clamp(((px - a.x) * dx + (pz - a.z) * dz) / (dx * dx + dz * dz || 1))
  return Math.hypot(px - a.x - k * dx, pz - a.z - k * dz)
}

const foldsOverPath = (path: Sample[], x: number, z: number, offset: number) =>
  path.some((q, j) => j > 0 && distance(x, z, path[j - 1]!, q) < offset * MIN_CLEARANCE_SHARE)

const turn = (p: WakePoint, q: WakePoint, r: WakePoint) => Math.sign((q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x))
const crosses = (a: WakePoint, b: WakePoint, c: WakePoint, d: WakePoint) => turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0

function cutOlderAtCrossings(left: (WakePoint | null)[], right: (WakePoint | null)[]): { left: Strip[]; right: Strip[] } {
  const broken = [new Set<number>(), new Set<number>()]
  for (let i = 1; i < left.length; i++) {
    const a = left[i - 1]
    const b = left[i]
    if (!a || !b) continue
    for (let j = 1; j < right.length; j++) {
      const c = right[j - 1]
      const d = right[j]
      if (c && d && crosses(a, b, c, d)) broken[i < j ? 0 : 1]!.add(Math.min(i, j))
    }
  }
  const runs = (line: (WakePoint | null)[], cut: Set<number>) => {
    const out: Strip[] = []
    let run: Strip = []
    line.forEach((p, i) => {
      if (!p || cut.has(i)) {
        if (run.length > 1) out.push(run)
        run = []
      }
      if (p) run.push(p)
    })
    if (run.length > 1) out.push(run)
    return out
  }
  return { left: runs(left, broken[0]!), right: runs(right, broken[1]!) }
}

export class Wake {
  private samples: Sample[] = []
  private head: Sample | null = null
  private now = 0
  private speed = 0
  private wetFade = 0
  private floatFade = 0
  private ripple = 0

  private clear() {
    this.samples = []
    this.head = null
    this.speed = 0
    this.floatFade = 0
  }

  step(dt: number, x: number, z: number, water: Water) {
    if (dt <= 0) {
      if (!this.head && water !== 'dry') this.enter(x, z)
      return
    }
    const d = Math.min(dt, 0.1)
    this.now += d
    if (water === 'dry') {
      this.wetFade = Math.max(0, this.wetFade - d / LEAVE_SECONDS)
      if (!this.wetFade) this.clear()
      return
    }
    const head = this.head
    if (!head || this.wetFade < 1 || Math.hypot(x - head.x, z - head.z) > TELEPORT_M) return this.enter(x, z)
    const gone = Math.hypot(x - head.x, z - head.z)
    this.speed += (gone / d - this.speed) * Math.min(1, d * 10)
    const moving = this.speed > MIN_SWIM_SPEED_M_S
    this.floatFade = clamp(this.floatFade + (moving ? -d / 0.25 : d / 0.8))
    this.ripple += d
    if (gone > 1e-5) {
      let last = this.samples.at(-1)!
      let left = Math.hypot(x - last.x, z - last.z)
      while (left >= SAMPLE_SPACING_M) {
        const k = SAMPLE_SPACING_M / left
        last = { x: last.x + (x - last.x) * k, z: last.z + (z - last.z) * k, distanceSwum: last.distanceSwum + SAMPLE_SPACING_M, born: this.now - d * clamp((left - SAMPLE_SPACING_M) / gone), speed: this.speed }
        this.samples.push(last)
        left -= SAMPLE_SPACING_M
      }
      this.head = { x, z, distanceSwum: last.distanceSwum + left, born: moving ? this.now : head.born, speed: moving ? this.speed : head.speed }
    }
    while (this.samples.length > 1 && (this.samples.length > MAX_SAMPLES || this.now - this.samples[0]!.born > WAKE_SECONDS)) this.samples.shift()
  }

  private enter(x: number, z: number) {
    this.clear()
    this.wetFade = 1
    this.head = { x, z, distanceSwum: 0, born: this.now - WAKE_SECONDS, speed: 0 }
    this.samples = [this.head]
  }

  strips(metresIntoWater: (x: number, z: number) => number): { left: Strip[]; right: Strip[]; ripple: Strip | null } {
    const head = this.head
    if (!head || !this.wetFade) return { left: [], right: [], ripple: null }
    const path = [...this.samples, head]
    const shown = (x: number, z: number) => clamp((metresIntoWater(x, z) - SHORE_GAP_M) / SHORE_FADE_M)
    const line = (side: 1 | -1) =>
      path.map((p, i): WakePoint | null => {
        const a = path[i - 1] ?? p
        const b = path[i + 1] ?? p
        const len = Math.hypot(b.x - a.x, b.z - a.z)
        const age = this.now - p.born
        const fresh = clamp(1 - age / WAKE_SECONDS)
        const off = OFFSET_AT_BODY_M + OFFSET_PER_METRE_BEHIND * (head.distanceSwum - p.distanceSwum) + OFFSET_M_PER_SECOND * age + 0.035 * handCutNoise(p.distanceSwum + side)
        const x = p.x + (side * ((b.z - a.z) * off)) / (len || 1)
        const z = p.z - (side * ((b.x - a.x) * off)) / (len || 1)
        const alpha = Math.min(1, fresh * 1.4) * clamp(p.speed / FULL_STRENGTH_SPEED_M_S) * this.wetFade * shown(x, z)
        if (len < 1e-4 || alpha < 0.01 || foldsOverPath(path, x, z, off)) return null
        return { x, z, halfWidth: HALF_WIDTH_M * (0.45 + 0.55 * fresh) * (1 + 0.3 * handCutNoise(p.distanceSwum * 1.7 + 3 * side)), alpha }
      })
    const u = (this.ripple / RIPPLE_SECONDS) % 1
    const alpha = 0.4 * this.floatFade * this.wetFade * (1 - u) * Math.min(1, u * 5)
    const radius = 0.4 + 0.55 * u
    const ripple = this.floatFade
      ? Array.from({ length: RIPPLE_SIDES + 1 }, (_, i) => {
          const at = ((i % RIPPLE_SIDES) / RIPPLE_SIDES) * Math.PI * 2
          const r = radius * (1 + 0.04 * handCutNoise(at * 2))
          const x = head.x + Math.cos(at) * r
          const z = head.z + Math.sin(at) * r
          return { x, z, halfWidth: 0.035, alpha: alpha * shown(x, z) }
        })
      : null
    return { ...cutOlderAtCrossings(line(1), line(-1)), ripple }
  }
}
