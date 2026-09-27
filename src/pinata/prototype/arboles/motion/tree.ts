// PROTOTYPE — one tree, alive (/prototype/arboles?action=…): its meshes wrapped in the groups that move them, and what
// it does. The whole tree rocks about its base on a damped spring (the wind's bend, a chop's shake), and the canopy
// rides on top of that on a softer spring of its own, pivoting at the crown's base, so it lags and swings further. The
// canopy can also squash and stretch (a piñata's wobble, the thud of landing) and scale (the burst, the regrow). Fruit
// hangs in the crown and ripens. Felled, it creaks over, topples about the front of its base with gravity's pull,
// thuds and bounces, lies a moment, and pops into a heap of logs and a stump.
import * as THREE from 'three'
import { logs, stump } from '../pieces'
import type { TreeBuilt, TreeKind } from '../types'
import { FRUIT_SCALE, type Fx } from './pieces'
import type { Settings } from './settings'

export type TreeState = 'standing' | 'creak' | 'toppling' | 'down' | 'popping' | 'felled' | 'bursting' | 'bare' | 'regrowing' | 'restoring'

/** hanging fruit per tree */
const HANG: Record<TreeKind, number> = { sabino: 10, encino: 10, anacahuita: 7, paloVerde: 9 }
/** logs in the heap */
const LOGS: Record<TreeKind, number> = { sabino: 5, encino: 4, anacahuita: 3, paloVerde: 3 }
/** which way each falls (away from where the gardener stands to chop it): toward open ground, clear of its neighbours,
 * and across the page's view (the ends outward, the middle two forward, toward the camera), so the fall reads */
const FALL: Record<TreeKind, [number, number]> = { sabino: [-0.95, 0.3], encino: [-0.4, 0.92], anacahuita: [0.5, 0.87], paloVerde: [0.95, 0.3] }

/** the unripe fruit's tint (multiplied over its paper) */
const UNRIPE = new THREE.Color(0.55, 0.82, 0.42)
const WHITE = new THREE.Color(1, 1, 1)
const UP = new THREE.Vector3(0, 1, 0)

// scratch
const qa = new THREE.Quaternion()
const qb = new THREE.Quaternion()
const va = new THREE.Vector3()
const vb = new THREE.Vector3()
const vc = new THREE.Vector3()
const ma = new THREE.Matrix4()
const mb = new THREE.Matrix4()
const col = new THREE.Color()

interface Spring2 {
  x: number
  z: number
  vx: number
  vz: number
}
const spring2 = (): Spring2 => ({ x: 0, z: 0, vx: 0, vz: 0 })
/** a damped spring toward (tx, tz) at natural frequency w (rad/s), damping ratio c, plus an acceleration (ax, az) */
function step2(s: Spring2, tx: number, tz: number, w: number, c: number, dt: number, ax = 0, az = 0) {
  s.vx += (-w * w * (s.x - tx) - 2 * c * w * s.vx + ax) * dt
  s.vz += (-w * w * (s.z - tz) - 2 * c * w * s.vz + az) * dt
  s.x += s.vx * dt
  s.z += s.vz * dt
}
/** a tilt in the ground plane (toward (x, z), by its length in rad) as a turn */
function tiltQ(q: THREE.Quaternion, x: number, z: number) {
  const a = Math.hypot(x, z)
  if (a < 1e-7) return q.identity()
  return q.setFromAxisAngle(va.set(z / a, 0, -x / a), a)
}
const easeInOut = (x: number) => x * x * (3 - 2 * x)
/** 0 → 1 with a springy overshoot */
const elastic = (x: number) => (x >= 1 ? 1 : 1 - Math.exp(-6 * x) * Math.cos(x * 10.5))

interface Slot {
  p: THREE.Vector3
  q: THREE.Quaternion
  ripe: number
  on: boolean
  /** gone: back in (s) */
  wait: number
}

/** what the tree hands the world each frame */
export interface Ctx {
  settings: Settings
  fx: Fx
  ground: (x: number, z: number) => number
  /** the wind's bend for this tree now (rad, toward x, z) and its gustiness (0…1) */
  wind: [number, number, number]
  /** fruit falls on its own when ripe (alive) */
  drops: boolean
}

export class TreeRig {
  readonly root = new THREE.Group()
  readonly tilt = new THREE.Group()
  readonly canopy = new THREE.Group()
  readonly hang: THREE.InstancedMesh
  readonly proxy: THREE.Mesh
  wood: { group: THREE.Group; built: TreeBuilt[]; t: number; out: boolean } | null = null

  // ── measured off the meshes ──
  /** the trunk's base centre (local), radius near the ground, and the top of the tree */
  readonly base = new THREE.Vector3()
  readonly R: number
  readonly H: number
  /** the crown: its base (the canopy's pivot), centre and half-width */
  readonly crownY: number
  readonly center = new THREE.Vector3()
  readonly crownR: number
  /** points on the canopy (local), for leaves to come off and fruit to hang from */
  readonly samples: THREE.Vector3[]
  readonly trunkTop: THREE.Vector3[]
  /** the way it falls (unit, ground plane), and the point on the trunk the axe meets (local, at `contactY`) */
  readonly d: THREE.Vector3
  readonly contact = new THREE.Vector3()
  /** where the hands meet the bark when it's shaken (local): on the fall side */
  readonly pushAt = new THREE.Vector3()
  readonly hinge = new THREE.Vector3()

  // ── what it's doing ──
  state: TreeState = 'standing'
  t = 0
  hits = 0
  /** set when the pop is done: the gardener may move on */
  done = false
  private sway = spring2()
  private lag = spring2()
  private squash = { s: 0, v: 0 }
  /** the canopy's own scale (burst, regrow) and the whole tree's (the pop) */
  private grow = 1
  private popS = 1
  private readonly popC = new THREE.Vector3()
  private fallA = 0
  private fallW = 0
  private landA = Math.PI / 2
  private bounces = 0
  private burstDone = false
  private readonly slots: Slot[]
  private readonly fruitScale: number
  /** the root's ground height (the tree stands at y = 0 on the page) */
  private readonly y0: number

  constructor(
    readonly kind: TreeKind,
    built: TreeBuilt,
    spot: [number, number],
    fruitBuilt: TreeBuilt,
  ) {
    this.root.position.set(spot[0], 0, spot[1])
    this.y0 = 0
    this.root.userData.perf = 'trees'
    this.tilt.matrixAutoUpdate = false
    this.canopy.matrixAutoUpdate = false
    this.root.add(this.tilt)
    this.tilt.add(this.canopy)
    const trunkPos: number[] = []
    const canopyPos: number[] = []
    const cbox = new THREE.Box3()
    let H = 0
    for (const m of built.meshes) {
      const mesh = new THREE.Mesh(m.geometry, m.material)
      mesh.castShadow = true
      mesh.receiveShadow = true
      m.geometry.computeBoundingBox()
      H = Math.max(H, m.geometry.boundingBox!.max.y)
      const pos = m.geometry.attributes.position!.array as ArrayLike<number>
      if (m.part === 'trunk') {
        this.tilt.add(mesh)
        for (let i = 0; i < pos.length; i++) trunkPos.push(pos[i]!)
      } else {
        this.canopy.add(mesh)
        cbox.union(m.geometry.boundingBox!)
        for (let i = 0; i < pos.length; i++) canopyPos.push(pos[i]!)
      }
    }
    this.H = H
    // the trunk's base: the centre of its lowest half-metre, its radius the median distance out a little above that
    let bx = 0
    let bz = 0
    let bn = 0
    for (let i = 0; i < trunkPos.length; i += 3)
      if (trunkPos[i + 1]! < 0.5) {
        bx += trunkPos[i]!
        bz += trunkPos[i + 2]!
        bn++
      }
    this.base.set(bn ? bx / bn : 0, 0, bn ? bz / bn : 0)
    const rs: number[] = []
    for (let i = 0; i < trunkPos.length; i += 3) {
      const y = trunkPos[i + 1]!
      if (y > 0.5 && y < 1.3) rs.push(Math.hypot(trunkPos[i]! - this.base.x, trunkPos[i + 2]! - this.base.z))
    }
    rs.sort((a, b) => a - b)
    this.R = rs.length ? rs[Math.floor(rs.length * 0.5)]! : 0.2
    if (cbox.isEmpty()) cbox.set(new THREE.Vector3(-1, H * 0.5, -1), new THREE.Vector3(1, H, 1))
    this.crownY = cbox.min.y
    cbox.getCenter(this.center)
    this.crownR = Math.max(cbox.max.x - cbox.min.x, cbox.max.z - cbox.min.z) / 2
    // canopy samples: random vertices
    const nC = canopyPos.length / 3
    const rand = mulberry(kind.length * 31 + nC)
    this.samples = Array.from({ length: Math.min(500, nC) }, () => {
      const i = Math.floor(rand() * nC) * 3
      return new THREE.Vector3(canopyPos[i]!, canopyPos[i + 1]!, canopyPos[i + 2]!)
    })
    const nT = trunkPos.length / 3
    this.trunkTop = []
    for (let k = 0; k < 400 && this.trunkTop.length < 80; k++) {
      const i = Math.floor(rand() * nT) * 3
      if (trunkPos[i + 1]! > this.crownY * 0.5) this.trunkTop.push(new THREE.Vector3(trunkPos[i]!, trunkPos[i + 1]!, trunkPos[i + 2]!))
    }
    // the fall, the hinge (the front of the base) and where the axe meets the trunk: the furthest-out point of the
    // bark facing the gardener, at the swing's height
    const [fx, fz] = FALL[kind]
    this.d = new THREE.Vector3(fx, 0, fz).normalize()
    this.hinge.copy(this.base).addScaledVector(this.d, this.R * 0.8)
    let best = this.R
    for (let i = 0; i < trunkPos.length; i += 3) {
      const y = trunkPos[i + 1]!
      if (Math.abs(y - 0.86) > 0.12) continue
      const x = trunkPos[i]! - this.base.x
      const z = trunkPos[i + 2]! - this.base.z
      const along = -(x * this.d.x + z * this.d.z)
      const side = Math.abs(x * this.d.z - z * this.d.x)
      if (side < this.R * 0.5 && along > best) best = along
    }
    this.contact.copy(this.base).addScaledVector(this.d, -best * 0.96).setY(0.86)
    // the other side, where it's pushed from (toward the way it would fall: the page's front for the middle two)
    let front = this.R
    for (let i = 0; i < trunkPos.length; i += 3) {
      const y = trunkPos[i + 1]!
      if (Math.abs(y - 1.1) > 0.15) continue
      const x = trunkPos[i]! - this.base.x
      const z = trunkPos[i + 2]! - this.base.z
      const along = x * this.d.x + z * this.d.z
      if (Math.abs(x * this.d.z - z * this.d.x) < this.R * 0.5 && along > front) front = along
    }
    this.pushAt.copy(this.base).addScaledVector(this.d, front).setY(1.1)
    // hanging fruit: on the crown's lower outside, a little below the surface
    this.fruitScale = FRUIT_SCALE[kind]
    const outer = this.samples.filter((p) => p.y < this.center.y + (cbox.max.y - this.center.y) * 0.2 && Math.hypot(p.x - this.center.x, p.z - this.center.z) > this.crownR * 0.45)
    const pickFrom = outer.length > 12 ? outer : this.samples
    this.slots = Array.from({ length: HANG[kind] }, (_, i) => {
      const p = pickFrom[Math.floor(rand() * pickFrom.length)]!.clone()
      p.y -= 0.06
      return { p, q: new THREE.Quaternion().setFromEuler(new THREE.Euler((rand() - 0.5) * 1.4, rand() * 6.3, (rand() - 0.5) * 1.4)), ripe: 0.2 + 0.8 * ((i * 0.37) % 1), on: true, wait: 0 }
    })
    this.hang = new THREE.InstancedMesh(fruitBuilt.meshes[0]!.geometry, fruitBuilt.meshes[0]!.material, this.slots.length)
    this.hang.castShadow = true
    this.hang.frustumCulled = false
    this.hang.setColorAt(0, WHITE)
    this.canopy.add(this.hang)
    // a stand-in to tap: a cylinder round the tree, drawn by no one
    const g = new THREE.CylinderGeometry(Math.max(0.9, this.crownR * 0.85), Math.max(0.6, this.R * 2.5), H, 10)
    g.translate(this.center.x, H / 2, this.center.z)
    this.proxy = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ visible: false }))
    this.proxy.userData.kind = kind
    this.pose()
  }

  get standing() {
    return this.state === 'standing' || this.state === 'regrowing'
  }
  /** it still has a canopy to shake */
  get leafy() {
    return this.state !== 'bare' && this.state !== 'bursting' && this.state !== 'felled' && this.state !== 'popping'
  }

  // ── from local to the world ──
  /** a point of the canopy (its own frame) in the world */
  canopyPoint(p: THREE.Vector3, out: THREE.Vector3) {
    return out.copy(p).applyMatrix4(this.canopy.matrixWorld)
  }
  /** a point of the trunk (the tree's frame) in the world */
  treePoint(p: THREE.Vector3, out: THREE.Vector3) {
    return out.copy(p).applyMatrix4(this.tilt.matrixWorld)
  }
  worldOf(p: THREE.Vector3, out: THREE.Vector3) {
    return out.copy(p).add(this.root.position)
  }

  // ── what it's told ──
  /** a chop: shakes it (away from the axe), sheds leaves and fruit, a puff of chips from the cut. Returns true on the last. */
  chop(ctx: Ctx, pinata: boolean): boolean {
    if (!this.standing) return false
    this.hits++
    const s = ctx.settings
    const k = 1 / Math.sqrt(this.H / 6)
    this.sway.vx += this.d.x * (pinata ? 0.08 : 0.2) * k
    this.sway.vz += this.d.z * (pinata ? 0.08 : 0.2) * k
    if (pinata) this.squash.v += 2.6
    this.shed(ctx, s.leaves, 1)
    this.dropFruit(ctx, s.fruit, false)
    this.chips(ctx, 14)
    if (this.hits < s.hits) return false
    if (pinata) {
      this.state = 'bursting'
      this.t = 0
      this.burstDone = false
    } else {
      this.state = 'creak'
      this.t = 0
    }
    return true
  }

  /** a push (toward `dir`): a good shake, ripe fruit down, a few leaves */
  shove(ctx: Ctx, dir: THREE.Vector3) {
    if (!this.standing) return
    const k = 1 / Math.sqrt(this.H / 6)
    this.sway.vx += dir.x * 0.1 * k
    this.sway.vz += dir.z * 0.1 * k
    this.shed(ctx, 5, 0.6)
    for (const sl of this.slots) if (sl.on && sl.ripe >= 0.9 && Math.random() < 0.6) this.release(ctx, sl, 0.4, 1.3)
  }

  /** back as it was: standing, whole, the logs gone (growing back in when `animate`) */
  restore(animate: boolean) {
    if (this.wood) this.wood.out = true
    this.hits = 0
    this.done = false
    this.fallA = this.fallW = 0
    this.bounces = 0
    this.sway = spring2()
    this.lag = spring2()
    this.squash = { s: 0, v: 0 }
    this.tilt.visible = true
    this.canopy.visible = true
    this.grow = 1
    for (const sl of this.slots) {
      sl.on = true
      sl.ripe = 0.2 + 0.6 * Math.random()
    }
    if (animate) {
      this.state = 'restoring'
      this.t = 0
      this.popS = 0
      this.popC.copy(this.base)
    } else {
      this.state = 'standing'
      this.popS = 1
      if (this.wood) this.dropWood()
    }
  }

  // ── each frame ──
  update(dt: number, ctx: Ctx) {
    const s = ctx.settings
    this.t += dt
    const [wx, wz, gust] = ctx.wind
    // the wind's bend: the whole tree a little, the canopy more; a chop's shake rocks it, the canopy lagging behind
    const h = this.H / 6
    const w = (2 * Math.PI * 0.55) / Math.sqrt(h)
    const ax0 = this.sway.vx
    const az0 = this.sway.vz
    step2(this.sway, wx, wz, w, 0.09, dt)
    const accX = (this.sway.vx - ax0) / Math.max(dt, 1e-4)
    const accZ = (this.sway.vz - az0) / Math.max(dt, 1e-4)
    const wc = w * 1.35
    step2(this.lag, wx * 0.9, wz * 0.9, wc, 0.14, dt, -accX * 0.9, -accZ * 0.9)
    // squash and stretch (a piñata's wobble, the landing's thud)
    const sq = this.squash
    const ws = 2 * Math.PI * 2.3
    sq.v += (-ws * ws * sq.s - 2 * 0.22 * ws * sq.v) * dt
    sq.s += sq.v * dt
    sq.s = THREE.MathUtils.clamp(sq.s, -0.35, 0.45)

    switch (this.state) {
      case 'creak': {
        // a slow lean, shuddering, a few leaves let go; then gravity has it
        const CREAK = 0.9
        const k = Math.min(1, this.t / CREAK)
        this.fallA = 0.06 * easeInOut(k) * k + 0.006 * Math.sin(this.t * 38) * (1 - k) * Math.min(1, this.t * 4)
        if (Math.random() < dt * 14) this.shed(ctx, 1, 0.3)
        if (k >= 1) {
          this.state = 'toppling'
          this.t = 0
          this.fallW = 0.22
          this.landA = this.landing(ctx)
        }
        break
      }
      case 'toppling': {
        // a rod tipping over its foot, a touch faster than life (cartoon weight)
        const K = ((3 * 9.8) / (2 * this.H)) * 1.6
        this.fallW += K * Math.sin(this.fallA + 0.05) * dt
        this.fallA += this.fallW * dt
        // the canopy trails the fall: air in the crown
        this.lag.vx -= this.d.x * this.fallW * 0.8 * dt
        this.lag.vz -= this.d.z * this.fallW * 0.8 * dt
        if (this.fallA >= this.landA) {
          this.fallA = this.landA
          const hitW = this.fallW
          if (this.bounces === 0) this.thud(ctx, hitW)
          this.bounces++
          if (this.bounces >= 3 || hitW < 0.35) {
            this.fallW = 0
            this.state = 'down'
            this.t = 0
          } else this.fallW = -hitW * (this.bounces === 1 ? 0.2 : 0.12)
        }
        break
      }
      case 'down':
        if (this.t > 1.1) {
          this.state = 'popping'
          this.t = 0
          // shrink about the fallen tree's middle
          this.popC.copy(this.center).applyMatrix4(this.tilt.matrix)
        }
        break
      case 'popping': {
        // swell a little, then shrink away fast; the logs and stump pop in
        const T0 = 0.1
        const T1 = 0.34
        if (this.t < T0) this.popS = 1 + 0.08 * (this.t / T0)
        else this.popS = Math.max(0, 1.08 * (1 - ((this.t - T0) / (T1 - T0)) ** 2))
        if (this.t >= T0 && !this.wood) {
          this.shed(ctx, Math.max(40, s.leaves * 2), 2.2, true)
          this.chips(ctx, 18, true)
          this.makeWood(ctx)
        }
        if (this.t >= T1) {
          this.popS = 0
          this.tilt.visible = false
          this.state = 'felled'
          this.done = true
        }
        break
      }
      case 'bursting': {
        // the piñata: swells, then bursts: leaves every way, confetti, fruit raining down
        const T0 = 0.075
        const T1 = 0.2
        if (this.t < T0) this.grow = 1 + 0.28 * (this.t / T0)
        else {
          if (!this.burstDone) this.burst(ctx)
          this.burstDone = true
          this.grow = Math.max(0, 1.28 * (1 - (this.t - T0) / (T1 - T0)))
        }
        if (this.t >= T1) {
          this.grow = 0
          this.canopy.visible = false
          this.state = 'bare'
          this.t = 0
          this.done = true
        }
        break
      }
      case 'bare':
        if (this.t > s.regrow) {
          this.state = 'regrowing'
          this.t = 0
          this.hits = 0
          this.canopy.visible = true
          for (const sl of this.slots) {
            sl.on = true
            sl.ripe = 0.1 + 0.3 * Math.random()
          }
        }
        break
      case 'regrowing':
        this.grow = elastic(this.t / 1.5)
        if (this.t > 1.5) {
          this.grow = 1
          this.state = 'standing'
          this.done = false
        }
        break
      case 'restoring':
        this.popS = elastic(this.t / 0.9)
        if (this.t > 0.9) {
          this.popS = 1
          this.state = 'standing'
        }
        break
    }

    // fruit ripens, and (alive) falls when ripe; the gone grows back
    if (this.leafy) this.ripen(dt, ctx)
    // alive: a leaf lets go now and then, more in the gusts
    if (this.leafy && this.state !== 'toppling' && Math.random() < dt * (0.12 + 0.9 * s.wind * gust) * (this.crownR / 2)) this.shed(ctx, 1, 0, false, true)
    if (this.wood) this.animateWood(dt)
    this.pose()
  }

  // ── the parts ──
  /** the groups' matrices, from the springs and the state */
  private pose() {
    const t = this.tilt.matrix
    // the sway (about the base), the fall (about the hinge), the pop (about its middle)
    tiltQ(qa, this.sway.x, this.sway.z)
    t.makeRotationFromQuaternion(qa)
    if (this.fallA) {
      qb.setFromAxisAngle(vb.set(this.d.z, 0, -this.d.x), this.fallA)
      ma.makeTranslation(-this.hinge.x, -this.hinge.y, -this.hinge.z)
      mb.makeRotationFromQuaternion(qb).multiply(ma)
      ma.makeTranslation(this.hinge.x, this.hinge.y, this.hinge.z)
      t.premultiply(mb.premultiply(ma))
    }
    if (this.popS !== 1) {
      const c = this.popC
      ma.makeTranslation(-c.x, -c.y, -c.z)
      mb.makeScale(this.popS, this.popS, this.popS).multiply(ma)
      ma.makeTranslation(c.x, c.y, c.z)
      t.premultiply(mb.premultiply(ma))
    }
    this.tilt.matrixWorldNeedsUpdate = true
    // the canopy: its lag about the crown's base, then squashed along the world's up (as seen from the tree) about
    // its middle, and scaled
    const cm = this.canopy.matrix
    const p = vc.set(this.center.x, this.crownY, this.center.z)
    tiltQ(qa, this.lag.x, this.lag.z)
    // the axis: the world's up, in the canopy's frame (the tree may be lying down)
    qb.setFromRotationMatrix(ma.extractRotation(t)).invert()
    const ax = va.copy(UP).applyQuaternion(qb).applyQuaternion(qb.copy(qa).invert())
    const s = this.squash.s
    const along = 1 - s
    const across = 1 + s * 0.5
    const g = this.grow
    // S = g (across I + (along − across) a aᵀ)
    const k = along - across
    const e = [across + k * ax.x * ax.x, k * ax.x * ax.y, k * ax.x * ax.z, k * ax.y * ax.x, across + k * ax.y * ax.y, k * ax.y * ax.z, k * ax.z * ax.x, k * ax.z * ax.y, across + k * ax.z * ax.z].map((v) => v * g)
    const c = this.center
    mb.set(e[0]!, e[1]!, e[2]!, 0, e[3]!, e[4]!, e[5]!, 0, e[6]!, e[7]!, e[8]!, 0, 0, 0, 0, 1)
    mb.multiply(ma.makeTranslation(-c.x, -c.y, -c.z))
    mb.premultiply(ma.makeTranslation(c.x - p.x, c.y - p.y, c.z - p.z))
    mb.premultiply(ma.makeRotationFromQuaternion(qa))
    mb.premultiply(ma.makeTranslation(p.x, p.y, p.z))
    cm.copy(mb)
    this.canopy.matrixWorldNeedsUpdate = true
    // the hanging fruit
    let n = 0
    for (const sl of this.slots) {
      if (!sl.on) continue
      const sc = this.fruitScale * (0.3 + 0.7 * sl.ripe)
      ma.compose(sl.p, sl.q, vb.set(sc, sc, sc))
      this.hang.setMatrixAt(n, ma)
      this.hang.setColorAt(n, col.copy(UNRIPE).lerp(WHITE, sl.ripe * sl.ripe))
      n++
    }
    this.hang.count = n
    this.hang.instanceMatrix.needsUpdate = true
    if (this.hang.instanceColor) this.hang.instanceColor.needsUpdate = true
    this.root.updateMatrixWorld(true)
  }

  /** the angle it lands at: where the canopy (or a limb) first meets the ground as it tips over */
  private landing(ctx: Ctx) {
    const pts = [...this.samples.filter((_, i) => i % 5 === 0), ...this.trunkTop]
    const axis = vb.set(this.d.z, 0, -this.d.x)
    for (let a = 0.3; a < 1.75; a += 0.01) {
      qa.setFromAxisAngle(axis, a)
      for (const p of pts) {
        va.copy(p).sub(this.hinge).applyQuaternion(qa).add(this.hinge)
        const gy = ctx.ground(this.root.position.x + va.x, this.root.position.z + va.z) - this.y0
        if (va.y < gy + 0.05) return a
      }
    }
    return Math.PI / 2
  }

  /** leaves off the canopy: `burst` 0 drifts, higher flings them out (a chop, the thud); `all` every way */
  shed(ctx: Ctx, n: number, burst: number, all = false, low = false) {
    if (!this.leafy && !all) return
    const pool = ctx.fx.leaves[this.kind]
    for (let i = 0; i < n; i++) {
      let sp = this.samples[Math.floor(Math.random() * this.samples.length)]!
      if (low && sp.y > this.center.y) sp = this.samples[Math.floor(Math.random() * this.samples.length)]!
      const at = this.canopyPoint(sp, va)
      const c = this.canopyPoint(this.center, vc)
      const out = vb.copy(at).sub(c)
      if (!all) out.y = 0
      out.normalize()
      const v = out.multiplyScalar(burst * (1.2 + 2.2 * Math.random()))
      if (!all && burst > 0) v.addScaledVector(this.d, burst * 1.1)
      v.y += all ? burst * (0.5 + Math.random()) : burst * (Math.random() * 1.2 - 0.4)
      pool.spawn(at, v, { born: 0, color: col.setScalar(0.85 + Math.random() * 0.25) })
    }
  }

  /** a puff of wood chips from where the axe bites (or, `all`, along the trunk as it pops) */
  chips(ctx: Ctx, n: number, all = false) {
    const pool = ctx.fx.wood
    for (let i = 0; i < n; i++) {
      if (all) vc.copy(this.base).addScaledVector(this.d, Math.random() * this.crownY).setY(0.3 + Math.random() * 0.4)
      else vc.copy(this.contact)
      const at = all ? this.worldOf(vc, va) : this.treePoint(vc, va)
      const side = vb.set(-this.d.z, 0, this.d.x).multiplyScalar((Math.random() - 0.5) * 3)
      side.addScaledVector(this.d, all ? (Math.random() - 0.5) * 3 : -(0.8 + Math.random() * 1.6))
      side.y = 1.2 + Math.random() * 2.4
      pool.spawn(at, side, { color: ctx.fx.woodColor(this.kind), scale: 0.8 + Math.random() * 0.9 })
    }
  }

  /** `n` fruit knocked loose: hanging ones first (the ripest), then any from the crown */
  dropFruit(ctx: Ctx, n: number, rain: boolean) {
    const on = this.slots.filter((s) => s.on).sort((a, b) => b.ripe - a.ripe)
    for (let i = 0; i < n; i++) {
      const sl = on[i]
      if (sl) this.release(ctx, sl, rain ? 2.5 : 0.6)
      else {
        const sp = this.samples[Math.floor(Math.random() * this.samples.length)]!
        const at = this.canopyPoint(sp, va)
        ctx.fx.fruit[this.kind].spawn(at, vb.set((Math.random() - 0.5) * (rain ? 5 : 1), rain ? 1 + Math.random() * 3 : 0, (Math.random() - 0.5) * (rain ? 5 : 1)), {
          born: 0,
          rest: ctx.drops ? undefined : 90,
        })
      }
    }
  }

  /** a hanging fruit lets go: a random `kick`, and `out` (m/s) flung away from the trunk (a shake) */
  private release(ctx: Ctx, sl: Slot, kick: number, out = 0) {
    const at = this.canopyPoint(sl.p, va)
    const ox = sl.p.x - this.base.x
    const oz = sl.p.z - this.base.z
    const ol = Math.hypot(ox, oz) || 1
    const o = out * (0.6 + 0.6 * Math.random())
    ctx.fx.fruit[this.kind].spawn(at, vb.set((Math.random() - 0.5) * kick + (ox / ol) * o, kick * 0.4 * Math.random() + out * 0.6, (Math.random() - 0.5) * kick + (oz / ol) * o), {
      scale: 0.3 + 0.7 * sl.ripe,
      rest: ctx.drops ? undefined : 90,
    })
    sl.on = false
    sl.wait = 3 + Math.random() * 6
    sl.ripe = 0
  }

  private ripen(dt: number, ctx: Ctx) {
    const r = ctx.settings.ripen
    for (const sl of this.slots) {
      if (!sl.on) {
        sl.wait -= dt * r
        if (sl.wait <= 0 && this.state === 'standing') {
          sl.on = true
          sl.ripe = 0
        }
        continue
      }
      sl.ripe = Math.min(1, sl.ripe + dt * r * 0.07)
      if (ctx.drops && sl.ripe >= 1 && this.state === 'standing' && Math.random() < dt * 0.035 * r) this.release(ctx, sl, 0.3)
    }
  }

  /** the thud: the canopy squashes, leaves fly up and out, whatever fruit is left shakes loose */
  private thud(ctx: Ctx, w: number) {
    this.squash.v += Math.min(4.5, w * 1.6)
    this.shed(ctx, Math.max(30, ctx.settings.leaves * 2), 2, true)
    this.dropFruit(ctx, this.slots.filter((s) => s.on).length, false)
  }

  /** the piñata's burst */
  private burst(ctx: Ctx) {
    const s = ctx.settings
    this.shed(ctx, Math.max(70, s.leaves * 3), 4.2, true)
    const c = this.canopyPoint(this.center, vc).clone()
    const pool = ctx.fx.confetti
    for (let i = 0; i < 320; i++) {
      const u = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.9 - 0.25, Math.random() - 0.5).normalize()
      const at = va.copy(c).addScaledVector(u, this.crownR * 0.5 * Math.random())
      pool.spawn(at, u.multiplyScalar(4 + Math.random() * 7), { color: ctx.fx.confettiColor(i) })
    }
    this.dropFruit(ctx, this.slots.filter((sl) => sl.on).length + 6, true)
  }

  // ── the logs and the stump ──
  private makeWood(ctx: Ctx) {
    const group = new THREE.Group()
    const yaw = Math.atan2(-this.d.z, this.d.x)
    const R = this.R
    // the logs: the trunk above its flare (thinner than the foot), cut to lengths from the tree's height
    const len = THREE.MathUtils.clamp(this.H * 0.2, 0.8, 1.8)
    const heap = logs(this.kind, R * 0.52, len, LOGS[this.kind])
    const st = stump(this.kind, R * 1.02, Math.min(0.5, 0.25 + R * 0.5))
    const put = (b: TreeBuilt, at: THREE.Vector3, delay: number) => {
      const g = new THREE.Group()
      g.position.copy(at)
      g.rotation.y = yaw
      g.scale.setScalar(1e-3)
      g.userData.delay = delay
      for (const m of b.meshes) {
        const mesh = new THREE.Mesh(m.geometry, m.material)
        mesh.castShadow = true
        mesh.receiveShadow = true
        g.add(mesh)
      }
      group.add(g)
    }
    // the heap where the trunk lay, a little out from the stump
    const out = R + len * 0.5 + 0.9 + this.crownY * 0.3
    const hx = this.base.x + this.d.x * out
    const hz = this.base.z + this.d.z * out
    const gy = ctx.ground(this.root.position.x + hx, this.root.position.z + hz) - this.y0
    put(heap, new THREE.Vector3(hx, gy, hz), 0.05)
    put(st, new THREE.Vector3(this.base.x, 0, this.base.z), 0)
    this.root.add(group)
    this.wood = { group, built: [heap, st], t: 0, out: false }
  }

  private animateWood(dt: number) {
    const w = this.wood!
    w.t += dt
    if (w.out) {
      // shrinking away (the tree's coming back)
      const k = Math.max(0, 1 - w.t / 0.3)
      for (const g of w.group.children) g.scale.setScalar(Math.max(1e-3, k))
      if (k <= 0) this.dropWood()
      return
    }
    for (const g of w.group.children) {
      const t = (w.t - (g.userData.delay as number)) / 0.55
      g.scale.setScalar(Math.max(1e-3, t <= 0 ? 0 : elastic(t)))
    }
  }

  private dropWood() {
    const w = this.wood
    if (!w) return
    w.group.removeFromParent()
    for (const b of w.built)
      for (const m of b.meshes) {
        m.geometry.dispose()
        m.material.dispose()
      }
    this.wood = null
  }

  /** where the logs lie, if they do (for the gardener to walk round) */
  get heap(): THREE.Vector3 | null {
    if (!this.wood || this.wood.out) return null
    const g = this.wood.group.children[0]
    return g ? this.worldOf(g.position, new THREE.Vector3()) : null
  }

  dispose() {
    this.dropWood()
    this.proxy.geometry.dispose()
    ;(this.proxy.material as THREE.Material).dispose()
    this.hang.dispose()
    // not removed from the scene here: the page's <primitive> does that when it unmounts
  }
}

function mulberry(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
