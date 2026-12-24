// PROTOTYPE — a phone's joystick (../parque/TouchFight.tsx) as pure input: the thumb's drag from the stick's centre, in
// screen pixels (y down), made into the push the gardener walks by (x to the right, y forward).

/** how far the knob goes from the centre (px): the rim, a full push */
export const STICK_R = 44
/** a push shorter than this share of the way is a resting thumb: it does not walk */
export const STICK_DEAD = 0.15
/** a push past this share of the way counts as held Shift: the legs sprint */
export const STICK_RUN = 0.9

/** a push of the joystick: x to the right, y forward, its length at most 1 */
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

/** whether the push is far enough to sprint */
export const stickRuns = (stick: Stick | null | undefined) => !!stick && Math.hypot(stick.x, stick.y) > STICK_RUN

/** the walk's forward and right, from the walk keys held (lower-case `KeyboardEvent.key`) and the joystick together */
export function walkAxes(keys: ReadonlySet<string>, stick?: Stick | null): { f: number; r: number } {
  const held = (a: string, b: string) => (keys.has(a) || keys.has(b) ? 1 : 0)
  return {
    f: held('w', 'arrowup') - held('s', 'arrowdown') + (stick?.y ?? 0),
    r: held('d', 'arrowright') - held('a', 'arrowleft') + (stick?.x ?? 0),
  }
}

/** whether Shift or the joystick asks for a sprint */
export const sprints = (keys: ReadonlySet<string>, stick?: Stick | null) => keys.has('shift') || stickRuns(stick)
