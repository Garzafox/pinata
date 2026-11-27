// PROTOTYPE — the direction the key light is placed at, which follows the sun in steps instead of every frame. The
// shadow map redraws whenever the light moves (jardin/quality.tsx ShadowMap), and with the clock running the sun turns
// ~0.25°/s, so a map redrawn on every change was redrawn 15–17 times a second while standing still. High up a shadow
// shifts little per degree, so the steps are coarse there; a low sun throws long tips that show a step, so they are
// finer, and below 12° (where the painted shadows are already at full, parque/sun.tsx) nothing is held back.
import type { Vector3 } from 'three'

const DEG = Math.PI / 180
/** the sun's height (sin of its elevation) from which a step is 0.15°, and from which it is 0.05° */
const HIGH_Y = Math.sin(20 * DEG)
const LOW_Y = Math.sin(12 * DEG)
/** cos of each step: the light moves on when the dot of the two unit directions falls below it */
const COS_HIGH = Math.cos(0.15 * DEG)
const COS_LOW = Math.cos(0.05 * DEG)

/** copies `want` into `applied` and returns true when the light should move: it has turned more than the step for
 *  `want`'s elevation, or `force` (a tween, a jump of the hour, the sun and moon swapping). Both are unit directions. */
export function stepTo(applied: Vector3, want: Vector3, force: boolean): boolean {
  if (!force && want.y >= LOW_Y) {
    const dot = applied.x * want.x + applied.y * want.y + applied.z * want.z
    if (dot >= (want.y >= HIGH_Y ? COS_HIGH : COS_LOW)) return false
  }
  applied.copy(want)
  return true
}
