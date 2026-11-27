// PROTOTYPE — the real light pool's slots (./LightPool.tsx), pure: which lamps are nearest, and each slot's lamp and
// weight. A lamp still near keeps its slot; a new one takes a free slot; a slot changes lamp only once its light has
// faded to nothing, so no light ever jumps (the shaders take each weight off that lamp's painted pool, ./material.ts).
export interface Slot {
  /** the lamp it lights now (−1: none) */
  lamp: number
  /** the lamp it should light (−1: none) */
  want: number
  weight: number
}

export function nearestLamps(lamps: readonly { x: number; z: number }[], x: number, z: number, reach: number, n: number): number[] {
  const near: { k: number; d: number }[] = []
  for (let k = 0; k < lamps.length; k++) {
    const d = Math.hypot(lamps[k]!.x - x, lamps[k]!.z - z)
    if (d < reach) near.push({ k, d })
  }
  near.sort((a, b) => a.d - b.d || a.k - b.k)
  return near.slice(0, n).map((p) => p.k)
}

export function assignSlots(slots: Slot[], near: readonly number[]) {
  for (const s of slots) s.want = near.includes(s.lamp) ? s.lamp : -1
  for (const l of near) {
    if (slots.some((s) => s.want === l)) continue
    const free = slots.find((s) => s.want === -1 && (s.lamp === -1 || !near.includes(s.lamp)))
    if (free) free.want = l
  }
}

export function stepSlot(s: Slot, dt: number, fade: number) {
  const target = s.lamp >= 0 && s.want === s.lamp ? 1 : 0
  s.weight = target > s.weight ? Math.min(1, s.weight + dt / fade) : Math.max(0, s.weight - dt / fade)
  if (s.weight === 0 && s.want !== s.lamp) s.lamp = s.want
}
