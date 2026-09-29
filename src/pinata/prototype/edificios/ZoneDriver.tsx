// PROTOTYPE — a landmark zone's per-frame hand-over (./zone.ts), mounted by the page from the start (it doesn't load
// the physics): before the walker, the zone wakes, hands the gardener over at its circle and copies the page's tap in;
// after the walker and the rides, before the gardener draws, the walker's pose goes back onto the gardener.
import { useEffect } from 'react'
import { useFrame } from '@react-three/fiber'
import type { GardenerState } from '../jardin/gardener'
import type { LandmarkZone } from './zone'

export function ZoneDriver({ zone, gardener }: { zone: LandmarkZone; gardener: GardenerState }) {
  // (the walk layer's walker runs at −1, the gardener at 0)
  useFrame(() => zone.update(gardener), -2)
  useFrame(() => zone.syncOut(gardener), -0.5)
  useEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as { __zones?: Record<string, unknown> }
    w.__zones ??= {}
    w.__zones[zone.key] = {
      zone,
      info: () => ({ ready: zone.ready, inside: zone.inside, wake: zone.wake, near: zone.near, d: Math.round(zone.dist(gardener.pos.x, gardener.pos.z) * 10) / 10, pos: gardener.pos.toArray().map((v) => Math.round(v * 100) / 100), yaw: gardener.yaw, grounded: zone.walker.grounded, riding: zone.rides.riding, hop: !!zone.rides.hop, prompt: zone.rides.prompt, air: zone.walker.air?.phase ?? null }),
    }
  }, [zone, gardener])
  return null
}
