// PROTOTYPE — the wake of the gardener in the water, as strips on the water line: two lines in a V along the path just
// swum, and a small ripple round a gardener that floats in place. Pure. The path is sampled by distance, so it has the
// same shape at each frame rate.
import type { Water } from './swim.ts'

export interface WakePoint {
  x: number
  z: number
  /** half the width of the strip (m) */
  half: number
  alpha: number
}
export type Strip = WakePoint[]

/** m of path between two samples */
const STEP = 0.2
/** seconds a part of the wake lasts, so a higher speed leaves a longer wake */
export const LIFE = 2.2
export const MAX_SAMPLES = 64
export const RIPPLE_SIDES = 24
/** m in one frame that no swimmer can do: the gardener was put somewhere else */
const JUMP = 1.5
/** m/s under which the gardener floats in place */
const MOVING = 0.4
/** m/s at which the lines have their full strength */
const FULL_SPEED = 2
/** half the V's opening at the body (m), what it gains for each m behind, and for each second */
const START = 0.3
const SPREAD = 0.24
const DRIFT = 0.1
const HALF_WIDTH = 0.075
/** a line's point is hidden where another part of the path is nearer than this share of its own offset: the inner side
 * of a sharp turn folds over itself there */
const CLEAR = 0.9
/** m into the water under which there is no wake, and the m over which it comes to full strength */
const SHORE = 0.1
const SHALLOW = 0.35
/** seconds the wake takes to go when the gardener leaves the water */
const LEAVE = 0.4
const RIPPLE_SECONDS = 2.2

interface Sample {
  x: number
  z: number
  /** m swum up to here */
  s: number
  born: number
  speed: number
}

const clamp = (v: number) => Math.min(1, Math.max(0, v))
/** a fixed unevenness for the metre `s` of the path, -1..1: the strips look cut by hand, and do not shimmer */
const uneven = (s: number) => 0.6 * Math.sin(s * 5.3) + 0.4 * Math.sin(s * 12.9 + 2)

function distance(px: number, pz: number, a: Sample, b: Sample) {
  const dx = b.x - a.x
  const dz = b.z - a.z
  const k = clamp(((px - a.x) * dx + (pz - a.z) * dz) / (dx * dx + dz * dz || 1))
  return Math.hypot(px - a.x - k * dx, pz - a.z - k * dz)
}

const turn = (p: WakePoint, q: WakePoint, r: WakePoint) => Math.sign((q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x))
const crosses = (a: WakePoint, b: WakePoint, c: WakePoint, d: WakePoint) => turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0

/** breaks the two lines where they cross, at the older of the two parts */
function untangle(left: (WakePoint | null)[], right: (WakePoint | null)[]): { left: Strip[]; right: Strip[] } {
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
  /** 1 in the water; it goes to 0 on land */
  private wet = 0
  /** how far the float's ripple has come in, 0..1 */
  private still = 0
  private ripple = 0

  private clear() {
    this.samples = []
    this.head = null
    this.speed = 0
    this.still = 0
  }

  step(dt: number, x: number, z: number, water: Water) {
    if (dt <= 0) {
      if (!this.head && water !== 'dry') this.enter(x, z)
      return
    }
    const d = Math.min(dt, 0.1)
    this.now += d
    if (water === 'dry') {
      this.wet = Math.max(0, this.wet - d / LEAVE)
      if (!this.wet) this.clear()
      return
    }
    const head = this.head
    if (!head || this.wet < 1 || Math.hypot(x - head.x, z - head.z) > JUMP) return this.enter(x, z)
    const gone = Math.hypot(x - head.x, z - head.z)
    this.speed += (gone / d - this.speed) * Math.min(1, d * 10)
    const moving = this.speed > MOVING
    this.still = clamp(this.still + (moving ? -d / 0.25 : d / 0.8))
    this.ripple += d
    if (gone > 1e-5) {
      let last = this.samples.at(-1)!
      let left = Math.hypot(x - last.x, z - last.z)
      while (left >= STEP) {
        const k = STEP / left
        last = { x: last.x + (x - last.x) * k, z: last.z + (z - last.z) * k, s: last.s + STEP, born: this.now - d * clamp((left - STEP) / gone), speed: this.speed }
        this.samples.push(last)
        left -= STEP
      }
      this.head = { x, z, s: last.s + left, born: moving ? this.now : head.born, speed: moving ? this.speed : head.speed }
    }
    while (this.samples.length > 1 && (this.samples.length > MAX_SAMPLES || this.now - this.samples[0]!.born > LIFE)) this.samples.shift()
  }

  private enter(x: number, z: number) {
    this.clear()
    this.wet = 1
    this.head = { x, z, s: 0, born: this.now - LIFE, speed: 0 }
    this.samples = [this.head]
  }

  /** the strips to draw now; `into` is how far into the water a point is (m; 0 or less on land) */
  strips(into: (x: number, z: number) => number): { left: Strip[]; right: Strip[]; ripple: Strip | null } {
    const head = this.head
    if (!head || !this.wet) return { left: [], right: [], ripple: null }
    const path = [...this.samples, head]
    const shown = (x: number, z: number) => clamp((into(x, z) - SHORE) / SHALLOW)
    const line = (side: 1 | -1) =>
      path.map((p, i): WakePoint | null => {
        const a = path[i - 1] ?? p
        const b = path[i + 1] ?? p
        const len = Math.hypot(b.x - a.x, b.z - a.z)
        const age = this.now - p.born
        const fresh = clamp(1 - age / LIFE)
        const off = START + SPREAD * (head.s - p.s) + DRIFT * age + 0.035 * uneven(p.s + side)
        const x = p.x + (side * ((b.z - a.z) * off)) / (len || 1)
        const z = p.z - (side * ((b.x - a.x) * off)) / (len || 1)
        const alpha = Math.min(1, fresh * 1.4) * clamp(p.speed / FULL_SPEED) * this.wet * shown(x, z)
        if (len < 1e-4 || alpha < 0.01 || path.some((q, j) => j > 0 && distance(x, z, path[j - 1]!, q) < off * CLEAR)) return null
        return { x, z, half: HALF_WIDTH * (0.45 + 0.55 * fresh) * (1 + 0.3 * uneven(p.s * 1.7 + 3 * side)), alpha }
      })
    const u = (this.ripple / RIPPLE_SECONDS) % 1
    const alpha = 0.4 * this.still * this.wet * (1 - u) * Math.min(1, u * 5)
    const radius = 0.4 + 0.55 * u
    const ripple = this.still
      ? Array.from({ length: RIPPLE_SIDES + 1 }, (_, i) => {
          const at = ((i % RIPPLE_SIDES) / RIPPLE_SIDES) * Math.PI * 2
          const r = radius * (1 + 0.04 * uneven(at * 2))
          const x = head.x + Math.cos(at) * r
          const z = head.z + Math.sin(at) * r
          return { x, z, half: 0.035, alpha: alpha * shown(x, z) }
        })
      : null
    return { ...untangle(line(1), line(-1)), ripple }
  }
}
