// PROTOTYPE — how a garden piñata gets about (the jardín's visitors, the park's residents and visitors): it picks one of
// the places it likes, by weight among the kinds of place the garden has; flies straight there, or walks the ground
// (never into water, stepping round pieces), or walks and swims; stands there a while playing its clip; then picks
// again. One frame at a time, on a state the caller keeps.
import * as THREE from 'three'
import type { Facts } from './facts'
import type { Species } from './species'
import { type Heightfield, SPAN, WATER, hills, inPlot } from './terrain'

const HALF = SPAN / 2

export interface Walker {
  pos: THREE.Vector3
  target: THREE.Vector3 | null
  /** the clip to play once there */
  clip: string | null
  /** seconds still to stand where it is */
  wait: number
  yaw: number
  t: number
}

export const newWalker = (): Walker => ({ pos: new THREE.Vector3(0, -50, 0), target: null, clip: null, wait: 0, yaw: 0, t: 0 })

export interface WanderWorld {
  species: Species
  /** the ground under a point (a swimmer floats at the surface) */
  groundY: (x: number, z: number) => number
  passable: (x: number, z: number) => boolean
  water: (x: number, z: number) => boolean
  /** somewhere it likes (a walker only picks dry spots), or null if the garden has none of its places */
  haunt: () => { p: THREE.Vector3; clip?: string } | null
}

/**
 * Its world in a garden: the shaped plot's ground (and, off the plot, `off`: the park's ground, or the jardín's hills),
 * its water, the pieces in its way (`blocked`), and its places read off the garden's facts.
 */
export function wanderWorld(species: Species, field: Heightfield, blocked: (x: number, z: number) => boolean, facts: React.RefObject<Facts | null>, off: (x: number, z: number) => number = hills): WanderWorld {
  const water = (x: number, z: number) => inPlot(x, z) && field.at(x, z) < WATER - 0.02
  return {
    species,
    water,
    groundY: (x, z) => {
      if (species.move === 'swim' && water(x, z)) return WATER - 0.1
      return Math.abs(x) < HALF && Math.abs(z) < HALF ? field.at(x, z) : off(x, z)
    },
    passable: (x, z) => {
      if (species.move === 'fly') return true
      if (species.move === 'walk' && water(x, z)) return false
      return !blocked(x, z)
    },
    haunt: () => {
      const f = facts.current
      if (!f) return null
      // a walker can't cross water, so it only picks spots on dry ground; a kind of place with none left counts as absent
      const dry = (list: THREE.Vector3[]) => (species.move === 'walk' ? list.filter((p) => !water(p.x, p.z)) : list)
      const spots = species.haunts.map((h) => ({ h, list: dry(f.spots[h.at]) })).filter((o) => o.list.length)
      const total = spots.reduce((a, o) => a + o.h.weight, 0)
      let r = Math.random() * total
      for (const { h, list } of spots) {
        r -= h.weight
        if (r > 0) continue
        const p = list[Math.floor(Math.random() * list.length)]!.clone()
        // a little scatter, so two visits don't stand on the same spot
        if (species.move !== 'fly') p.add(new THREE.Vector3((Math.random() - 0.5) * 0.5, 0, (Math.random() - 0.5) * 0.5))
        return { p, clip: h.clip }
      }
      return null
    },
  }
}

/**
 * One frame of going about. `straight`: head for the target without stepping round what's in the way (leaving, over
 * the hills). Returns the clip to play, the height to show it at (a flier bobs as it flies), and whether it has just
 * reached its target (then, unless `straight`, it stands there a few seconds).
 */
export function wander(m: Walker, dt: number, w: WanderWorld, straight = false): { clip: string; y: number; arrived: boolean } {
  const sp = w.species
  m.t += dt
  let clip = sp.clips.idle
  let arrived = false
  if (m.wait > 0) {
    // at a spot: its clip there, or standing about
    m.wait -= dt
    clip = m.clip ?? sp.clips.idle
    if (m.wait <= 0) {
      const next = w.haunt()
      m.target = next?.p ?? null
      m.clip = next?.clip ?? null
    }
  } else if (m.target) {
    const inWater = sp.move === 'swim' && w.water(m.pos.x, m.pos.z)
    clip = inWater && sp.clips.swim ? sp.clips.swim : sp.clips.move
    const dx = m.target.x - m.pos.x
    const dz = m.target.z - m.pos.z
    const dy = sp.move === 'fly' ? m.target.y - m.pos.y : 0
    const dist = Math.hypot(dx, dy, dz)
    if (dist < 0.2) {
      arrived = true
      if (!straight) m.wait = 3 + Math.random() * 5
    } else {
      // turn toward the target (it faces +x at rest), stepping round what's in the way
      const want = Math.atan2(-dz, dx)
      let heading = want
      const step = Math.min(dist, sp.speed * dt)
      if (sp.move !== 'fly' && !straight) {
        heading = NaN
        for (const off of [0, 0.7, -0.7, 1.4, -1.4]) {
          const a = want + off
          if (w.passable(m.pos.x + Math.cos(a) * 0.4, m.pos.z - Math.sin(a) * 0.4)) {
            heading = a
            break
          }
        }
      }
      if (Number.isNaN(heading)) m.wait = 0.5 // boxed in: stop, then choose again
      else {
        let turn = heading - m.yaw
        turn = Math.atan2(Math.sin(turn), Math.cos(turn))
        m.yaw += turn * Math.min(1, dt * 4)
        m.pos.x += Math.cos(heading) * step * (dist > 0 ? Math.hypot(dx, dz) / dist : 1)
        m.pos.z -= Math.sin(heading) * step * (dist > 0 ? Math.hypot(dx, dz) / dist : 1)
        if (sp.move === 'fly') m.pos.y += (dy / dist) * step
      }
    }
  } else {
    m.target = w.haunt()?.p ?? null
    if (!m.target) m.wait = 2
  }
  const y = sp.move === 'fly' ? m.pos.y + (m.wait > 0 ? 0 : Math.sin(m.t * 5) * 0.08) : w.groundY(m.pos.x, m.pos.z)
  if (sp.move !== 'fly') m.pos.y += (y - m.pos.y) * Math.min(1, dt * 8)
  return { clip, y: sp.move === 'fly' ? y : m.pos.y, arrived }
}
