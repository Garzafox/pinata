// PROTOTYPE — a phone's joystick (../parque/TouchFight.tsx) as pure input: the thumb's drag from the stick's centre, in
// screen pixels (y down), made into the push the gardener walks by (x to the right, y forward).

/** how far the knob goes from the centre (px): the rim, a full push */
export const STICK_R = 44
/** a push shorter than this share of the way is a resting thumb: it does not walk */
export const STICK_DEAD = 0.15
/** a push past this share of the way counts as held Shift: the legs sprint */
export const STICK_RUN = 0.9

export interface Stick {
  x: number
  y: number
}

/** where the knob sits for a drag of (dx, dy) px: with the thumb, held at the rim */
export function knobAt(dx: number, dy: number): { x: number; y: number } {
  const d = Math.hypot(dx, dy)
  const k = d > STICK_R ? STICK_R / d : 1
  return { x: dx * k, y: dy * k }
}

/** the push for a drag of (dx, dy) px, its length at most 1; null for a resting thumb */
export function stickFrom(dx: number, dy: number): Stick | null {
  const at = knobAt(dx, dy)
  const x = at.x / STICK_R
  const y = -at.y / STICK_R
  return Math.hypot(x, y) < STICK_DEAD ? null : { x, y }
}

export const stickRuns = (stick: Stick | null | undefined) => !!stick && Math.hypot(stick.x, stick.y) > STICK_RUN
