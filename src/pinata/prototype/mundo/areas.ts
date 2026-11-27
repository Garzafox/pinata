// PROTOTYPE — what each area of the park thinks of you (docs/pinata-logic-and-behaviour.md, decisions 16 and 45): the
// park in AREA-metre squares, each keeping a reputation per kind of piñata from −100 to +100 that only witnesses and
// gossip change. New piñatas appearing there start from half of it; each game day it fades FADE of the way back to 0.
export const AREA = 128
/** the share of a reputation lost each game day */
export const FADE = 0.2
/** below this a faded reputation is dropped */
const GONE = 0.5

export const areaOf = (x: number, z: number) => `${Math.floor(x / AREA)},${Math.floor(z / AREA)}`

/** an area's reputation per kind (kinds with none are absent) */
export type Reputation = Record<string, number>

export class Areas {
  readonly rep = new Map<string, Reputation>()

  get(kind: string, x: number, z: number): number {
    return this.rep.get(areaOf(x, z))?.[kind] ?? 0
  }

  /** moves a kind's reputation where (x, z) is by `delta`, kept within −100…100 */
  add(kind: string, x: number, z: number, delta: number) {
    const k = areaOf(x, z)
    const r = this.rep.get(k) ?? {}
    r[kind] = Math.max(-100, Math.min(100, (r[kind] ?? 0) + delta))
    this.rep.set(k, r)
  }

  /** a game day passed: every reputation fades toward 0 */
  fadeDay(days = 1) {
    const keep = (1 - FADE) ** days
    for (const [k, r] of this.rep) {
      for (const kind of Object.keys(r)) {
        const v = r[kind]! * keep
        if (Math.abs(v) < GONE) delete r[kind]
        else r[kind] = v
      }
      if (!Object.keys(r).length) this.rep.delete(k)
    }
  }

  toJSON(): Record<string, Reputation> {
    return Object.fromEntries(this.rep)
  }

  /** replaces what it holds with a save's, dropping what's malformed */
  load(raw: unknown) {
    this.rep.clear()
    if (!raw || typeof raw !== 'object') return
    for (const [k, r] of Object.entries(raw as Record<string, unknown>)) {
      if (!/^-?\d+,-?\d+$/.test(k) || !r || typeof r !== 'object') continue
      const clean: Reputation = {}
      for (const [kind, v] of Object.entries(r as Record<string, unknown>))
        if (typeof v === 'number' && Number.isFinite(v)) clean[kind] = Math.max(-100, Math.min(100, v))
      if (Object.keys(clean).length) this.rep.set(k, clean)
    }
  }

  static from(raw: unknown): Areas {
    const a = new Areas()
    a.load(raw)
    return a
  }
}
