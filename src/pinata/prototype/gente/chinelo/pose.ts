// PROTOTYPE — throwaway look test (see ./chinelo.ts): the Chinelo's own clip, the brinco. A skip-hop on the spot:
// each beat the body pops up and lands with a little give, one knee kicking up under the robe (right, then left),
// the shoulders shrugging with the arms, bent at the elbows, flapping at the sides, and the head bobbing a beat behind
// so the plumes (on their own bone, see chinelo.ts) swing after it. Eight hops in a 6 s loop; the stage scales `legs`
// by the stride (0.7 under the robe), so the kicks are sized for that.
import type { Amounts, Euler3, Pose } from '../../humano/pose'
import type { Motion } from '../special'

const TAU = Math.PI * 2
/** hops per second: eight in the 6 s loop */
const BEAT = 8 / 6

function brinco(t: number, a: Amounts): Pose {
  const T = t * a.rate
  const beat = T * BEAT
  const k = Math.floor(beat)
  const u = beat - k
  // this beat's kicking leg: +1 right, −1 left
  const s = k % 2 === 0 ? 1 : -1
  const up = Math.sin(Math.PI * u)
  // the hop: up through the beat, a little give on landing either side of it
  const land = Math.exp(-((u / 0.1) ** 2)) + Math.exp(-(((1 - u) / 0.1) ** 2))
  const hop = 0.05 * up ** 1.3 - 0.02 * land
  // the kick peaks mid-air
  const kick = up ** 2
  // a slow look round, once per loop
  const slow = Math.sin((T * TAU) / 6)
  const rot: Record<string, Euler3> = {}
  const L = a.legs
  for (const [n, sd] of [['R', 1], ['L', -1]] as const) {
    const kk = sd === s ? kick : 0
    // both knees give on landing; the kicking one comes up and forward, a little out
    // (the kick stays under the robe: the knee can't come forward more than ~0.35 rad without poking through it)
    rot[`thigh${n}`] = [-sd * 0.12 * kk * L, 0, (0.14 * land + 0.5 * kk) * L]
    rot[`shin${n}`] = [0, 0, -(0.28 * land + 1.25 * kk) * L]
    rot[`foot${n}`] = [0, 0, (0.14 * land + 0.15 * kk) * L]
    rot[`toes${n}`] = [0, 0, 0]
    // arms: bent at the elbows, out at the sides, flapping up with each hop (the shrug), hands loose
    // the arm on the kicking side swings up high, the other drops a little: they take turns, beat by beat
    const flap = Math.sin(TAU * u - 0.5)
    const hi = sd === s ? up * up : 0
    rot[`upperarm${n}`] = [-sd * (0.42 + 0.16 * up + 0.3 * hi + 0.08 * flap) * a.arms, sd * 0.1 * a.arms, (0.25 + 0.06 * up + 0.4 * hi) * a.arms]
    rot[`forearm${n}`] = [0, 0, (1.35 + 0.22 * flap + 0.25 * hi) * a.arms]
    rot[`hand${n}`] = [sd * 0.2 * flap * a.hands, 0, (-0.2 + 0.25 * Math.sin(TAU * u - 1.3)) * a.hands]
  }
  // the body leans off the kicking leg and turns toward it; the chest answers, bouncing forward on the landing
  rot.pelvis = [-s * 0.07 * kick * a.body, (s * 0.12 * kick + 0.18 * slow) * a.body, 0]
  rot.spine = [s * 0.035 * kick * a.body, -0.06 * slow * a.body, -0.05 * land * a.body]
  rot.chest = [s * 0.03 * kick * a.body, -s * 0.06 * kick * a.body, (-0.06 * land + 0.03 * up) * a.body]
  // the head bobs a beat behind the body, and looks round slowly
  const bob = Math.sin(TAU * u - 1.1)
  rot.neck = [0, 0.12 * slow * a.head, 0]
  rot.head = [s * 0.05 * kick * a.head, 0.15 * slow * a.head, -0.07 * bob * a.head]
  // the plumes swing after the head
  const lag = Math.sin(TAU * u - 2.2)
  rot.plume = [s * 0.08 * Math.sin(Math.PI * u - 0.9) * a.head, 0, (0.1 * lag - 0.03) * a.head]
  return { rot, curl: { R: (0.3 + 0.2 * up) * a.hands, L: (0.3 + 0.2 * up) * a.hands }, lift: [0, hop * a.body, 0] }
}

export const MOTION: Motion = { special: { label: 'Brinco (hop dance)', pose: brinco }, stride: 0.7 }
