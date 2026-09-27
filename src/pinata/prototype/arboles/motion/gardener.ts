// PROTOTYPE — the gardener among the trees (/prototype/arboles?action=…): a small walker driving the Vestidor outfit's
// rig (../../vestidor/Dressed) through its AnimControls, the clock its own (so the page's speed and pause reach the
// swing). It walks to a spot (round the trunks and the log heaps), turns to face, and does what it came for: chops
// (the humano chop clip, the axe in its right fist), pushes a trunk (a shove pose laid over the idle), or bends for a
// fruit. It steps back from a falling tree. The poses the clips don't have (the shove, the bend) are set on the bones
// after Dressed has posed them, eased in and out.
import * as THREE from 'three'
import type { AnimControls } from '../../paper/AnimPanel'
import { BODIES, type Outfit, strideOf } from '../../vestidor/outfit'
import { AXE_GRIP, axe } from '../axe'

export const WALK = 2.2
const eul = new THREE.Euler()
const qa = new THREE.Quaternion()

export type Overlay = 'push' | 'pick' | null

export class Walker {
  readonly pos = new THREE.Vector3(-0.3, 0, 4.5)
  yaw = -Math.PI / 2
  readonly anim: AnimControls = { playing: false, speed: 1, time: 0, clip: 'idle', values: {}, stats: { triangles: 0, calls: 0 }, wire: false }
  /** the idle's own clock (kept apart so a clip change doesn't jump it) */
  private idleT = 0
  private walkT = 0
  /** the axe, in the right fist once the rig is there */
  readonly axe = axe()
  private axeOn = false
  wantAxe = false
  /** the overlay pose: which, its time, its weight (eased) */
  overlay: Overlay = null
  overlayT = 0
  private overlayW = 0
  private overlayKind: Overlay = null
  private bones: Map<string, THREE.Bone> | null = null
  group: THREE.Group | null = null

  constructor(public outfit: Outfit) {
    this.axe.position.set(...AXE_GRIP.position)
    this.axe.rotation.set(...AXE_GRIP.rotation)
    this.axe.visible = false
    this.axe.traverse((o) => void (o.castShadow = true))
  }

  get size() {
    return BODIES[this.outfit.body].size
  }

  forward(out = new THREE.Vector3()) {
    return out.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw))
  }
  right(out = new THREE.Vector3()) {
    return out.set(Math.sin(this.yaw), 0, Math.cos(this.yaw))
  }

  /** a point in the figure's own frame (+x forward, +y up, +z right, at the average body's size) in the world */
  local(x: number, y: number, z: number, out = new THREE.Vector3()) {
    const [sx, sy, sz] = this.size
    const f = this.forward(new THREE.Vector3())
    const r = this.right(new THREE.Vector3())
    return out
      .copy(this.pos)
      .addScaledVector(f, x * sx)
      .addScaledVector(r, z * sz)
      .add(new THREE.Vector3(0, y * sy, 0))
  }

  /** where to stand so a point in the figure's frame (x forward, z right) lands on `at`, facing `facing` */
  standFor(at: THREE.Vector3, facing: THREE.Vector3, x: number, z: number) {
    const [sx, , sz] = this.size
    const yaw = Math.atan2(-facing.z, facing.x)
    const f = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw))
    const r = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw))
    const p = at.clone().addScaledVector(f, -x * sx).addScaledVector(r, -z * sz)
    p.y = 0
    return { pos: p, yaw }
  }

  // ── the clock and clips, each frame ──
  idle(dt: number) {
    this.idleT += dt
    this.anim.clip = 'idle'
    this.anim.time = this.idleT
  }
  /** walking at `speed` m/s (negative: backing up) */
  walk(dt: number, speed: number) {
    const stride = WALK * this.size[1] * strideOf(this.outfit)
    this.walkT += (dt * speed) / stride
    this.anim.clip = 'walk'
    this.anim.time = this.walkT
  }
  chop(time: number) {
    this.anim.clip = 'chop'
    this.anim.time = time
  }

  /** turns toward `yaw` at most `rate` rad/s; true when there */
  turn(yaw: number, dt: number, rate = 5) {
    let d = yaw - this.yaw
    d = Math.atan2(Math.sin(d), Math.cos(d))
    const step = rate * dt
    if (Math.abs(d) <= step) {
      this.yaw = yaw
      return true
    }
    this.yaw += Math.sign(d) * step
    return false
  }

  /** the rig's found (the outfit loads a moment after mounting): the axe goes in the fist */
  attach() {
    if (this.bones || !this.group) return
    const hand = this.group.getObjectByName('handR')
    if (!hand) return
    const bones = new Map<string, THREE.Bone>()
    this.group.traverse((o) => o instanceof THREE.Bone && bones.set(o.name, o))
    this.bones = bones
    hand.add(this.axe)
  }

  /** the page clock's time since the last pose (the director adds each step; the pose uses it up) */
  pending = 0

  /** after Dressed has posed the rig: the axe shown or not, and the overlay pose laid over the clip */
  afterPose() {
    const dt = this.pending
    this.pending = 0
    this.attach()
    if (this.wantAxe !== this.axeOn) {
      this.axeOn = this.wantAxe
      this.axe.visible = this.wantAxe
    }
    // ease the overlay in and out
    if (this.overlay) this.overlayKind = this.overlay
    this.overlayW = THREE.MathUtils.clamp(this.overlayW + (this.overlay ? dt : -dt) / 0.22, 0, 1)
    if (!this.bones || this.overlayW <= 0 || !this.overlayKind) return
    const w = this.overlayW * this.overlayW * (3 - 2 * this.overlayW)
    const t = this.overlayT
    const set = (name: string, x: number, y: number, z: number) => {
      const b = this.bones!.get(name)
      if (!b) return
      qa.setFromEuler(eul.set(x, y, z))
      b.quaternion.slerp(qa, w)
    }
    if (this.overlayKind === 'push') {
      // a shove: lean in, arms out straight at the trunk, palms flat, the back leg driving; three shoves a cycle
      const cyc = (t % 0.7) / 0.7
      const e = cyc < 0.35 ? Math.sin((cyc / 0.35) * Math.PI * 0.5) : Math.cos(((cyc - 0.35) / 0.65) * Math.PI * 0.5)
      set('pelvis', 0, 0, -0.08 - 0.06 * e)
      set('spine', 0, 0, -0.14 - 0.12 * e)
      set('chest', 0, 0, -0.1 - 0.08 * e)
      set('neck', 0, 0, 0.18 + 0.1 * e)
      set('upperarmR', 0.18, 0, 1.55 + 0.12 * e)
      set('upperarmL', -0.18, 0, 1.55 + 0.12 * e)
      set('forearmR', 0, 0, 0.75 - 0.6 * e)
      set('forearmL', 0, 0, 0.75 - 0.6 * e)
      set('handR', 0, 0, -1.0)
      set('handL', 0, 0, -1.0)
      set('thighR', 0, 0, 0.42)
      set('shinR', 0, 0, -0.5)
      set('thighL', 0, 0, -0.32 - 0.1 * e)
      set('shinL', 0, 0, -0.08)
      set('footL', 0, 0, 0.3)
    } else if (this.overlayKind === 'pick') {
      // a bend from the hips and knees, both hands down to the ground in front
      const e = Math.sin(Math.min(1, t / 0.9) * Math.PI)
      set('pelvis', 0, 0, -0.35 * e)
      set('spine', 0, 0, -0.4 * e)
      set('chest', 0, 0, -0.2 * e)
      set('neck', 0, 0, 0.3 * e)
      set('thighR', 0, 0, 0.95 * e)
      set('thighL', 0, 0, 0.8 * e)
      set('shinR', 0, 0, -1.25 * e)
      set('shinL', 0, 0, -1.1 * e)
      set('footR', 0, 0, 0.35 * e)
      set('footL', 0, 0, 0.3 * e)
      set('upperarmR', 0.12, 0, 0.7 * e)
      set('upperarmL', -0.12, 0, 0.7 * e)
      set('forearmR', 0, 0, 0.35 * e)
      set('forearmL', 0, 0, 0.35 * e)
      const pel = this.bones.get('pelvis')
      if (pel) pel.position.y -= 0.2 * e * w
    }
  }
}
