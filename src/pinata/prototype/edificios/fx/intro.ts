// PROTOTYPE — the intro's clock and the rise's camera: a mutable Intro (which intro, how far in, playing or frozen)
// the FxLayer advances every frame, and the sweeping camera path of the rise (a turn and a half-circle round the site
// from high over the map, down to the view it hands control back at). Reusable: the park's "landmark discovered"
// moment is the same Intro on the same rig.
import * as THREE from 'three'
import type { FxRig } from './patch'

export type IntroMode = 'off' | 'rise' | 'popup'
export const INTRO_MODES: readonly IntroMode[] = ['rise', 'popup', 'off']

export class Intro {
  mode: IntroMode = 'off'
  /** seconds into it */
  t = 0
  playing = false
  /** held at `t` (screenshots) */
  frozen = false
  /** the rise's camera is flying */
  sweep = false

  /** the intro's length on a rig: until the map has faded and the gears are gone */
  total(rig: FxRig, mode: IntroMode = this.mode) {
    return mode === 'rise' ? rig.schedule.rise.total : mode === 'popup' ? rig.schedule.popup.total : 0
  }

  /** when the last part lands */
  end(rig: FxRig, mode: IntroMode = this.mode) {
    return mode === 'rise' ? rig.schedule.rise.end : mode === 'popup' ? rig.schedule.popup.end : 0
  }

  play(mode: IntroMode) {
    this.mode = mode
    this.t = 0
    this.playing = mode !== 'off'
    this.frozen = false
    this.sweep = mode === 'rise'
  }

  /** holds the intro at a fraction of the way to its last part landing (0 = the bare map, 1 = all up) */
  freeze(rig: FxRig, mode: IntroMode, fraction: number, sweep = true) {
    this.mode = mode
    this.t = Math.max(0, fraction) * this.end(rig, mode)
    this.playing = false
    this.frozen = mode !== 'off'
    this.sweep = sweep && mode === 'rise'
  }

  stop() {
    this.mode = 'off'
    this.playing = false
    this.frozen = false
    this.sweep = false
  }
}

const ease = (u: number) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2)

/**
 * The rise's camera at `u` (0…1) round the site `center`, ending at `cam` looking at `target`: it starts high over the
 * map looking down, sweeps ~240° round while it comes down and in. Writes into `pos` and `look`.
 */
export function sweepAt(u: number, center: THREE.Vector2, cam: THREE.Vector3, target: THREE.Vector3, pos: THREE.Vector3, look: THREE.Vector3) {
  const e = ease(THREE.MathUtils.clamp(u, 0, 1))
  const dx = cam.x - target.x
  const dz = cam.z - target.z
  const r1 = Math.hypot(dx, dz)
  const a1 = Math.atan2(dz, dx)
  const a = a1 - (1 - e) * 4.2
  const r = THREE.MathUtils.lerp(r1 * 1.25, r1, e)
  const y = THREE.MathUtils.lerp(Math.max(240, cam.y), cam.y, e)
  const tx = THREE.MathUtils.lerp(center.x, target.x, e)
  const tz = THREE.MathUtils.lerp(center.y, target.z, e)
  pos.set(tx + Math.cos(a) * r, y, tz + Math.sin(a) * r)
  look.set(tx, THREE.MathUtils.lerp(0, target.y, e), tz)
}
