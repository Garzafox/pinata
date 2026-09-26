// PROTOTYPE — throwaway look test (see ./quijote.ts): Don Quijote's own clip, "Tilting at windmills" (a 7.6 s loop).
// He stands noble, lance planted and chin up; spots the giant and points the lance at it; crouches and couches the
// lance, charges on the spot (knees pumping, the plume streaming back); lunges; hits (a jolt up the lance) and is
// flung back, then staggers about dizzy, the head wobbling and Mambrino's basin sliding round on it; and recovers his
// noble pose. The pose is keyframed (key poses eased into one another) with the running, the jolt and the dizziness
// laid over it. The right hand keeps the lance through the two-bone IK (../../mariachi/pose.ts `reach`): each key
// says where the grip is and which way the lance points, in the world, and the arm is solved for it in the chest's
// frame, so the body can crouch, lunge and reel while the lance goes where it's aimed. The left forearm, with the
// shield, is solved the same way and rolled so the shield faces where it's wanted. The legs keep the lower foot on
// the ground (the pelvis drops to it). Everything is in the body kit's coordinates: the stage scales him tall.
import * as THREE from 'three'
import { BONES, forearmDir, joints } from '../../humano/body'
import type { Amounts, Euler3, Pose } from '../../humano/pose'
import { reach } from '../../mariachi/pose'
import type { Motion } from '../special'
import { lanceRest, shieldRest } from './quijote'

const TAU = Math.PI * 2
const LOOP = 7.6
const sm = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b)
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const A = (p: readonly number[]) => V(p[0]!, p[1]!, p[2]!)
const eul = (q: THREE.Quaternion): Euler3 => {
  const e = new THREE.Euler().setFromQuaternion(q, 'XYZ')
  return [e.x, e.y, e.z]
}
const mixE = (a: Euler3, b: Euler3, t: number): Euler3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

const PIV = new Map(BONES.map((b) => [b.name, b.pivot]))
const piv = (n: string) => PIV.get(n)!

// ── legs: 2D (x, y) forward kinematics, to keep the lower foot on the ground (as the Viejito's) ──────────────────
const rot2 = (v: [number, number], a: number): [number, number] => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a)]
const HIP_OFF: [number, number] = [piv('thighR')[0] - piv('pelvis')[0], piv('thighR')[1] - piv('pelvis')[1]]
const THIGH_V: [number, number] = [piv('shinR')[0] - piv('thighR')[0], piv('shinR')[1] - piv('thighR')[1]]
const SHIN_V: [number, number] = [piv('footR')[0] - piv('shinR')[0], piv('footR')[1] - piv('shinR')[1]]
function ankle(pz: number, thighWorld: number, shin: number): [number, number] {
  const h = rot2(HIP_OFF, pz)
  const k = rot2(THIGH_V, thighWorld)
  const a = rot2(SHIN_V, thighWorld + shin)
  return [h[0] + k[0] + a[0], h[1] + k[1] + a[1]]
}
const ANKLE0 = ankle(0, 0, 0)
/** a leg: the thigh at a world pitch, the knee bent by `shin`, the foot kept near level (`toe` below level) */
function leg(rot: Record<string, Euler3>, n: 'R' | 'L', pz: number, thighWorld: number, shin: number, toe = 0) {
  rot[`thigh${n}`] = [0, 0, thighWorld - pz]
  rot[`shin${n}`] = [0, 0, shin]
  rot[`foot${n}`] = [0, 0, -(thighWorld + shin) + toe]
}

// ── the chest's frame, to solve the arms in ──────────────────────────────────────────────────────────────────────
function chestMatrix(rot: Record<string, Euler3>, lift: readonly number[]) {
  const m = new THREE.Matrix4()
  const t = new THREE.Matrix4()
  const r = new THREE.Matrix4()
  const e = new THREE.Euler()
  let prev: readonly number[] = [0, 0, 0]
  for (const n of ['pelvis', 'spine', 'chest']) {
    const p = piv(n)
    const off: readonly number[] = n === 'pelvis' ? lift : [0, 0, 0]
    t.makeTranslation(p[0] - prev[0]! + off[0]!, p[1] - prev[1]! + off[1]!, p[2] - prev[2]! + off[2]!)
    const x = rot[n] ?? [0, 0, 0]
    r.makeRotationFromEuler(e.set(x[0], x[1], x[2]))
    m.multiply(t).multiply(r)
    prev = p
  }
  return m
}
const toChest = (M: THREE.Matrix4, p: THREE.Vector3) => p.clone().applyMatrix4(M.clone().invert()).add(A(piv('chest')))

/** the rotation taking the frame (x0, y0) to (x1, y1) (each orthonormalised, y against x) */
function frameTo(x0: THREE.Vector3, y0: THREE.Vector3, x1: THREE.Vector3, y1: THREE.Vector3) {
  const basis = (x: THREE.Vector3, y: THREE.Vector3) => {
    const X = x.clone().normalize()
    const Y = y.clone().sub(X.clone().multiplyScalar(y.dot(X))).normalize()
    return new THREE.Matrix4().makeBasis(X, Y, X.clone().cross(Y))
  }
  return new THREE.Quaternion().setFromRotationMatrix(basis(x1, y1).multiply(basis(x0, y0).transpose()))
}

// the lance at rest (it rides handR) and the wrist it hangs from
const LR = lanceRest()
const WR = A(joints(1).wrist)
const GRIP0 = A(LR.fist)
const DIR0 = A(LR.dir)
/** the palm's side of the lance at rest: in toward the body */
const PALM0 = V(0, 0, -1)
/** the shield at rest (it rides forearmL) */
const SR = shieldRest()
const SH_N0 = A(SR.n)
const FORE_L0 = A(forearmDir(-1))
const REST_R: Euler3[] = [[0.14, 0, 0.04], [0, 0, 0.18]]
const REST_L: Euler3[] = [[-0.14, 0, 0.04], [0, 0, 0.18]]

/** the right arm set so the lance's grip is at `grip` (world) pointing along `dir`, the palm in toward the body */
function holdLance(rot: Record<string, Euler3>, M: THREE.Matrix4, grip: THREE.Vector3, dir: THREE.Vector3, amount: number) {
  const palm = PALM0.clone().sub(dir.clone().multiplyScalar(PALM0.dot(dir)))
  const qw = frameTo(DIR0, PALM0, dir, palm)
  const wrist = grip.clone().sub(GRIP0.clone().sub(WR).applyQuaternion(qw))
  const rc = new THREE.Quaternion().setFromRotationMatrix(M)
  const R = reach(1, toChest(M, wrist), V(-0.35, -1, 0.55), rc.invert().multiply(qw))
  rot.upperarmR = mixE(REST_R[0]!, R.upper, amount)
  rot.forearmR = mixE(REST_R[1]!, R.fore, amount)
  rot.handR = mixE([0, 0, 0], R.hand, amount)
}

/** the left arm set so the wrist is at `wrist` (world), the elbow toward `pole`, the forearm rolled so the shield faces `face` */
function holdShield(rot: Record<string, Euler3>, M: THREE.Matrix4, wrist: THREE.Vector3, pole: THREE.Vector3, face: THREE.Vector3, amount: number) {
  const L = reach(-1, toChest(M, wrist), pole)
  const rc = new THREE.Quaternion().setFromRotationMatrix(M)
  const qArm = rc.clone().multiply(L.q.upper).multiply(L.q.fore)
  const axis = FORE_L0.clone().applyQuaternion(qArm)
  const n1 = SH_N0.clone().applyQuaternion(qArm)
  const want = face.clone().sub(axis.clone().multiplyScalar(face.dot(axis))).normalize()
  const angle = Math.atan2(n1.clone().cross(want).dot(axis), n1.dot(want))
  const fore = L.q.fore.clone().multiply(new THREE.Quaternion().setFromAxisAngle(FORE_L0, angle))
  rot.upperarmL = mixE(REST_L[0]!, L.upper, amount)
  rot.forearmL = mixE(REST_L[1]!, eul(fore), amount)
}

// ── the key poses ────────────────────────────────────────────────────────────────────────────────────────────────
interface Key {
  /** the lance: its grip (world) and its direction */
  grip: THREE.Vector3
  dir: THREE.Vector3
  /** the left wrist (world), the way the shield faces */
  wristL: THREE.Vector3
  face: THREE.Vector3
  /** pitches (about z; negative leans forward): pelvis, spine, chest, neck, head */
  pz: number
  sp: number
  ch: number
  nk: number
  hd: number
  /** the legs: world thigh pitch and knee bend, per side */
  tR: number
  kR: number
  tL: number
  kL: number
  /** the pelvis drifting forward or back (x) */
  dx: number
  /** the left hand's curl */
  cL: number
}

const NOBLE: Key = {
  grip: V(0.22, 0.8, 0.29),
  dir: V(0.06, 1, 0.02).normalize(),
  wristL: V(0.02, 0.9, -0.22),
  face: V(0.35, 0, -1).normalize(),
  pz: 0,
  sp: 0.03,
  ch: 0.06,
  nk: 0.02,
  hd: 0.12,
  tR: 0.04,
  kR: 0,
  tL: -0.04,
  kL: 0,
  dx: 0,
  cL: 0.75,
}
const POINT: Key = {
  grip: V(0.36, 1.18, 0.3),
  dir: V(1, 0.66, 0.03).normalize(),
  wristL: V(0.2, 1.0, -0.22),
  face: V(1, 0.1, -0.35).normalize(),
  pz: -0.02,
  sp: 0.02,
  ch: 0.08,
  nk: 0.12,
  hd: 0.22,
  tR: 0.3,
  kR: -0.3,
  tL: -0.12,
  kL: 0,
  dx: 0.02,
  cL: 0.6,
}
const COUCH: Key = {
  grip: V(0.2, 0.9, 0.25),
  dir: V(1, -0.03, -0.035).normalize(),
  wristL: V(0.24, 0.95, -0.15),
  face: V(1, 0.05, -0.2).normalize(),
  pz: -0.3,
  sp: -0.16,
  ch: -0.1,
  nk: 0.26,
  hd: 0.22,
  tR: 0.4,
  kR: -0.62,
  tL: 0.28,
  kL: -0.55,
  dx: 0,
  cL: 0.6,
}
const LUNGE: Key = {
  grip: V(0.5, 0.86, 0.2),
  dir: V(1, -0.08, -0.05).normalize(),
  wristL: V(-0.12, 0.92, -0.36),
  face: V(0.3, 0, -1).normalize(),
  pz: -0.2,
  sp: -0.14,
  ch: -0.12,
  nk: 0.24,
  hd: 0.14,
  tR: 0.95,
  kR: -1.05,
  tL: -0.42,
  kL: -0.08,
  dx: 0.1,
  cL: 0.3,
}
const RECOIL: Key = {
  grip: V(0.26, 1.08, 0.3),
  dir: V(0.25, 1, 0.3).normalize(),
  wristL: V(0.05, 1.08, -0.42),
  face: V(0.2, 0.3, -1).normalize(),
  pz: 0.1,
  sp: 0.12,
  ch: 0.12,
  nk: 0.1,
  hd: 0.3,
  tR: 0.22,
  kR: -0.3,
  tL: -0.24,
  kL: -0.18,
  dx: -0.02,
  cL: 0.15,
}
const DIZZY: Key = {
  grip: V(0.24, 0.92, 0.33),
  dir: V(0.65, 0.4, 0.45).normalize(),
  wristL: V(0.08, 0.96, -0.4),
  face: V(0.4, 0.2, -1).normalize(),
  pz: 0.04,
  sp: 0.06,
  ch: 0.0,
  nk: 0.02,
  hd: 0.06,
  tR: 0.16,
  kR: -0.36,
  tL: 0.1,
  kL: -0.3,
  dx: -0.09,
  cL: 0.2,
}

/** the keys in time (s): noble, the point, crouch and couch, the charge, the lunge, the hit, reeling, noble again */
const KEYS: [number, Key][] = [
  [0.0, NOBLE],
  [0.55, NOBLE],
  [1.2, POINT],
  [1.8, POINT],
  [2.35, COUCH],
  [3.95, COUCH],
  [4.3, LUNGE],
  [4.52, LUNGE],
  [4.85, RECOIL],
  [5.4, DIZZY],
  [6.35, DIZZY],
  [7.05, NOBLE],
  [LOOP, NOBLE],
]

function mixKey(a: Key, b: Key, t: number): Key {
  const out = { ...a }
  for (const k of Object.keys(a) as (keyof Key)[]) {
    const x = a[k]
    const y = b[k]
    if (x instanceof THREE.Vector3) (out as unknown as Record<string, unknown>)[k] = x.clone().lerp(y as THREE.Vector3, t)
    else (out as unknown as Record<string, number>)[k] = (x as number) + ((y as number) - (x as number)) * t
  }
  out.dir = out.dir.clone().normalize()
  out.face = out.face.clone().normalize()
  return out
}

function keyAt(T: number): Key {
  for (let i = 0; i + 1 < KEYS.length; i++) {
    const [t0, k0] = KEYS[i]!
    const [t1, k1] = KEYS[i + 1]!
    if (T <= t1) return mixKey(k0, k1, sm(t0, t1, T))
  }
  return NOBLE
}

// ── the clip ─────────────────────────────────────────────────────────────────────────────────────────────────────
export function tilting(t: number, a: Amounts): Pose {
  const T = (((t * a.rate) % LOOP) + LOOP) % LOOP
  const k = keyAt(T)

  // the charge: knees pumping on the spot, a bounce, the lance bobbing, the chest twisting
  const RUN = sm(2.2, 2.55, T) * (1 - sm(3.9, 4.15, T))
  const run = T * TAU * 2.6
  // the hit: a sharp jolt up the lance as it strikes the sail
  const hit = Math.exp(-(((T - 4.55) / 0.06) ** 2))
  const buzz = hit * Math.sin(T * TAU * 18)
  // the dizziness: builds as he reels back, fades as he pulls himself together
  const DIZ = sm(4.7, 5.3, T) * (1 - sm(6.2, 7.0, T))
  const w = T * TAU * 1.05
  // the point: a proud little shake of the lance at the giant
  const shake = sm(1.2, 1.35, T) * (1 - sm(1.65, 1.85, T)) * Math.sin(T * TAU * 4)

  const rot: Record<string, Euler3> = {}
  const pz = (k.pz + 0.04 * RUN * Math.sin(run * 2) + 0.05 * DIZ * Math.sin(w * 0.5)) * a.body
  rot.pelvis = [(0.05 * RUN * Math.sin(run) + 0.1 * DIZ * Math.sin(w)) * a.body, (0.1 * RUN * Math.sin(run) + 0.1 * DIZ * Math.sin(w * 0.5 + 1)) * a.body, pz]
  rot.spine = [-0.08 * DIZ * Math.sin(w + 0.6) * a.body, 0, (k.sp - 0.02 * hit) * a.body]
  rot.chest = [(-0.1 * DIZ * Math.sin(w + 1.2)) * a.body, (-0.14 * RUN * Math.sin(run)) * a.body, (k.ch + 0.03 * RUN * Math.sin(run * 2 + 1) + 0.1 * hit) * a.body]
  // the head: chin up when noble, eyes on the giant, and in the dizziness a slow wobbling circle
  rot.neck = [0.1 * DIZ * Math.sin(w + 2) * a.head, 0.08 * DIZ * Math.sin(w * 0.7) * a.head, k.nk * a.head]
  rot.head = [
    (0.28 * DIZ * Math.sin(w) + 0.03 * RUN * Math.sin(run)) * a.head,
    (0.18 * DIZ * Math.sin(w * 0.5 + 0.4) + 0.05 * Math.sin(T * TAU * 0.3) * (1 - RUN)) * a.head,
    (k.hd + 0.13 * DIZ * Math.cos(w) - 0.04 * RUN * Math.sin(run * 2) + 0.15 * hit) * a.head,
  ]

  // the legs: the key's stance, pumping in the charge, tottering in the dizziness
  const legPose = (n: 'R' | 'L', thigh: number, knee: number, off: number) => {
    const p = run + off
    const swing = Math.sin(p)
    const flex = Math.max(0, Math.cos(p))
    const st = w * 1.2 + off
    const totter = Math.max(0, Math.sin(st)) ** 2
    const th = thigh + RUN * (0.5 * swing + 0.22 * flex) + DIZ * 0.4 * totter
    const kn = knee - RUN * (0.95 * flex * flex + 0.1) - DIZ * 0.6 * totter
    leg(rot, n, pz, th * a.legs, kn * a.legs, (0.25 * RUN * Math.max(0, -swing)) * a.legs)
  }
  legPose('R', k.tR, k.kR, 0)
  legPose('L', k.tL, k.kL, Math.PI)
  // the pelvis drops so the lower foot stands on the ground; a little hop in the charge
  const aR = ankle(pz, rot.thighR![2] + pz, rot.shinR![2])
  const aL = ankle(pz, rot.thighL![2] + pz, rot.shinL![2])
  const low = aR[1] < aL[1] ? aR : aL
  const hop = RUN * 0.03 * Math.max(0, Math.sin(run * 2 - 0.5)) ** 2
  const lift: Euler3 = [(k.dx + 0.03 * DIZ * Math.sin(w * 0.6)) * a.body, (ANKLE0[1] - low[1] + hop) * a.legs, (0.05 * DIZ * Math.sin(w) + 0.01 * RUN * Math.sin(run)) * a.body]
  const M = chestMatrix(rot, lift)

  // the lance: the key's frame, bobbing in the charge, jolting at the hit, the tip circling in the dizziness
  const grip = k.grip.clone().add(V(0.01 * RUN * Math.sin(run * 2), 0.018 * RUN * Math.sin(run * 2 + 0.8) + 0.02 * buzz, 0.006 * buzz))
  const dir = k.dir
    .clone()
    .add(V(0, 0.03 * RUN * Math.sin(run * 2 + 1.6) + 0.05 * shake + 0.12 * buzz, 0))
    .add(V(0.12 * DIZ * Math.cos(w * 0.9), 0.1 * DIZ * Math.sin(w * 0.9), 0.14 * DIZ * Math.sin(w * 0.9 + 1)))
    .normalize()
  holdLance(rot, M, grip, dir, a.arms)
  // the shield arm: the key's place, flapping a little for balance in the dizziness
  const wristL = k.wristL.clone().add(V(0.02 * RUN * Math.sin(run), 0.015 * RUN * Math.sin(run * 2) + 0.05 * DIZ * Math.sin(w * 1.3), -0.03 * DIZ * Math.sin(w * 1.3 + 1)))
  holdShield(rot, M, wristL, V(-0.3, -0.6, -1), k.face, a.arms)
  rot.handL = [0, 0, (0.15 + 0.2 * DIZ * Math.sin(w * 1.3)) * a.hands]

  // Mambrino's basin: jumps at the hit, then slides round the head as it wobbles, and settles back
  const settle = sm(6.2, 7.2, T) * (1 - sm(7.2, LOOP, T))
  rot.basin = [
    (0.2 * DIZ * Math.sin(w - 0.9) + 0.06 * settle * Math.sin(T * TAU * 2.2)) * a.head,
    0.25 * DIZ * Math.sin(w * 0.5 - 0.5) * a.head,
    (-0.16 * DIZ * Math.cos(w - 0.9) - 0.22 * hit + 0.02 * RUN * Math.sin(run * 2 - 0.6)) * a.head,
  ]
  // the plume streams back in the charge and whips about at the hit and in the dizziness
  rot.plume = [(0.25 * DIZ * Math.sin(w - 1.8) + 0.3 * buzz) * a.head, 0, (0.35 * RUN + 0.12 * RUN * Math.sin(run * 2 - 1.2) + 0.3 * DIZ * Math.cos(w - 1.8) + 0.4 * hit) * a.head]

  return { rot, curl: { R: 0.95, L: k.cL * a.hands }, lift }
}

/** his stills: the noble pose (the lance planted upright beside him, the left fist on the hip behind the shield, chin up) */
const STAND = tilting(0, { arms: 1, legs: 1, body: 1, head: 1, hands: 1, rate: 1 })

/**
 * Reciting a poem to Dulcinea: the lance planted as in his stills, four lines of verse with a breath between. Each line
 * the jaw opens on the syllables (a carved jaw on the 'jaw' bone: rotating it about −z drops the chin), the head lifts
 * at the line's start and nods on the stresses, the chest swells on the breath; the free left arm, shield and all,
 * declaims — raised to the sky, swept out to the side, pointed far off to the horizon, and back to the hip.
 */
const RECITE = 10
/** the four lines: when each starts and ends (s) */
const LINES: [number, number][] = [
  [0.4, 2.5],
  [2.9, 5.0],
  [5.4, 7.6],
  [8.0, 9.6],
]
/** the free arm on each line: the wrist (world, the kit's coordinates), the way the shield faces, the fingers' curl */
const GESTURES = [
  // (kept well out to the side and forward, so the hand and the shield never cross the face)
  { wrist: V(0.3, 1.62, -0.6), face: V(0.5, 0.5, -0.7).normalize(), curl: 0.08 },
  { wrist: V(0.05, 1.3, -0.66), face: V(0.7, 0.1, -0.7).normalize(), curl: 0.12 },
  { wrist: V(0.48, 1.2, -0.62), face: V(0.15, -0.35, -1).normalize(), curl: 0.55 },
  { wrist: V(0.34, 1.12, -0.46), face: V(0.5, 0.3, -0.8).normalize(), curl: 0.15 },
]
/** 0 … 1 while line `i` is being said (eased in and out), and the syllables' opening in it */
function line(t: number, i: number) {
  const [a, b] = LINES[i]!
  const on = sm(a - 0.25, a + 0.1, t) * (1 - sm(b - 0.1, b + 0.25, t))
  // uneven syllables, a stressed one now and then
  const u = (t - a) * 4.3
  const syl = Math.max(0, Math.sin(u * Math.PI + 0.6 * Math.sin(u * 1.7))) ** 1.5
  const stress = 0.5 + 0.5 * Math.max(0, Math.sin(u * Math.PI * 0.5 + 1))
  return { on, open: on * syl * (0.55 + 0.45 * stress), stress: on * stress }
}

function recite(t0: number, a: Amounts): Pose {
  const t = (t0 * a.rate) % RECITE
  const rot: Record<string, Euler3> = { ...STAND.rot }
  // which gesture the arm is in: blended over from one line to the next, back to the hip at the end
  const w = LINES.map((_, i) => line(t, i))
  const arm = w.map((l) => l.on)
  const armOn = Math.min(1, arm.reduce((s, x) => s + x, 0))
  const open = w.reduce((s, l) => s + l.open, 0)
  const stress = w.reduce((s, l) => s + l.stress, 0)
  const lineStart = LINES.reduce((s, [st]) => s + sm(st - 0.3, st, t) * (1 - sm(st + 0.4, st + 1.1, t)), 0)
  const breath = Math.sin(t * TAU * 0.25)

  // the body: chest swelling on the breath, leaning into each line; head up at a line's start, nodding on stresses
  rot.spine = [0, 0.04 * Math.sin(t * 0.7) * a.body, (0.02 * breath - 0.03 * armOn) * a.body]
  rot.chest = [0.02 * Math.sin(t * 0.9) * a.body, (0.08 * armOn * Math.sin(t * 0.5)) * a.body, (0.03 * breath + 0.04 * armOn) * a.body]
  rot.neck = [0, 0.1 * Math.sin(t * 0.55) * a.head, 0.08 * lineStart * a.head]
  rot.head = [0.05 * Math.sin(t * 0.8) * a.head, 0.12 * Math.sin(t * 0.43 + 1) * a.head, (0.14 * lineStart - 0.06 * stress * Math.sin(t * 8) - 0.05 * (1 - armOn)) * a.head]
  rot.jaw = [0, 0, -0.2 * open * a.head]
  // the basin shifts a touch with the head's bobs; the plume sways
  rot.basin = [0.02 * Math.sin(t * 3.1) * a.head, 0, -0.03 * lineStart * a.head]
  rot.plume = [0.1 * Math.sin(t * 2.3) * a.head, 0, 0.12 * Math.sin(t * 1.7 + 1) * a.head]

  // the free arm: the gesture of the line being said, easing from the hip and back
  const lift: Euler3 = STAND.lift as Euler3
  const M = chestMatrix(rot, lift)
  const wrist = V(0, 0, 0)
  const face = V(0, 0, 0)
  let curl = 0
  const total = arm.reduce((s, x) => s + x, 0) || 1
  GESTURES.forEach((g, i) => {
    const k = arm[i]! / total
    wrist.addScaledVector(g.wrist, k)
    face.addScaledVector(g.face, k)
    curl += g.curl * k
  })
  // a little flourish on the stresses
  wrist.add(V(0, 0.02 * stress * Math.sin(t * 7), 0.015 * stress * Math.cos(t * 5)))
  if (armOn > 0.001) {
    const rest = { upper: STAND.rot.upperarmL!, fore: STAND.rot.forearmL! }
    holdShield(rot, M, wrist, V(-0.3, -0.6, -1), face.normalize(), a.arms)
    rot.upperarmL = mixE(rest.upper, rot.upperarmL!, armOn)
    rot.forearmL = mixE(rest.fore, rot.forearmL!, armOn)
    rot.handL = mixE(STAND.rot.handL ?? [0, 0, 0], [0.2 * Math.sin(t * 3) * a.hands, -0.3, -0.2], armOn)
  }
  return { rot, curl: { R: 0.95, L: STAND.curl.L + (curl - STAND.curl.L) * armOn }, lift }
}

export const MOTION: Motion = {
  special: { label: 'Tilting at windmills', pose: tilting },
  more: { recite: { label: 'Reciting a poem', pose: recite } },
  stand: STAND,
  stride: 1,
  grip: { R: 0.85 },
  size: [0.9, 1.12, 0.9],
}
