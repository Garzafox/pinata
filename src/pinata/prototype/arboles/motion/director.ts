// PROTOTYPE — the trees' world (/prototype/arboles?action=…): the wind, the trees, the pieces and the gardener, stepped
// together each frame on one clock (the panel's speed and pause), and what the panel's buttons ask for: fell a tree
// (walk up, chop until it goes, step back and watch), shake one (walk up, shove), collect the fruit on the ground (one
// by one, nearest first), reset. With auto-chop on, the gardener moves on to the next standing tree when one is down,
// and when none is left the trees grow back and it starts again.
import * as THREE from 'three'
import { CHOP_IMPACT, CHOP_PERIOD } from '../../humano/pose'
import type { Outfit } from '../../vestidor/outfit'
import { KINDS, type TreeKind } from '../types'
import { WALK, Walker } from './gardener'
import type { Fx, Piece } from './pieces'
import type { Action, Hub } from './settings'
import type { Ctx, TreeRig } from './tree'

type Task =
  | { k: 'idle' }
  | { k: 'walk'; to: THREE.Vector3; yaw: number; then: Task; label: string }
  | { k: 'face'; yaw: number; then: Task; label: string }
  | { k: 'chop'; tree: TreeRig; t: number; hits: number; pinata: boolean }
  | { k: 'finish'; tree: TreeRig; t: number }
  | { k: 'back'; left: number; then: Task }
  | { k: 'watch'; tree: TreeRig; t: number }
  | { k: 'push'; tree: TreeRig; t: number; shoves: number }
  | { k: 'pick'; piece: Piece; t: number; hopped: boolean }
  | { k: 'wait'; t: number; then: () => Task }

const START = new THREE.Vector3(-0.3, 0, 4.5)
/** where the axe's head is at impact, in the figure's frame (see ../../humano/pose.ts CHOP_IMPACT) */
const AXE_AT = { x: 0.83, z: -0.31 }
const NAME: Record<TreeKind, string> = { sabino: 'el sabino', encino: 'el encino', anacahuita: 'la anacahuita', paloVerde: 'el palo verde' }
const WIND_DIR = new THREE.Vector2(0.92, 0.38).normalize()
const smooth = (a: number, b: number, x: number) => {
  const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}

const va = new THREE.Vector3()
const vb = new THREE.Vector3()

export class Director {
  time = 0
  action: Action = 'alive'
  readonly g: Walker
  private task: Task = { k: 'idle' }
  collected = 0
  /** the fruit being fetched, one after another */
  private collecting = false
  private readonly ctx: Ctx

  constructor(
    readonly hub: Hub,
    readonly trees: TreeRig[],
    readonly fx: Fx,
    readonly ground: (x: number, z: number) => number,
    outfit: Outfit,
  ) {
    this.g = new Walker(outfit)
    this.g.pos.copy(START)
    this.ctx = { settings: hub.settings, fx, ground, wind: [0, 0, 0], drops: true }
  }

  tree(kind: TreeKind) {
    return this.trees.find((t) => t.kind === kind)
  }

  // ── the panel's commands ──
  target(kind: TreeKind) {
    this.hub.settings.target = kind
    this.hub.onTarget?.(kind)
  }

  fell(kind: TreeKind) {
    const tree = this.tree(kind)
    this.collecting = false
    this.target(kind)
    if (!tree || !tree.standing) return
    if (this.busyWith(tree)) return
    const at = new THREE.Vector3().copy(tree.contact).add(tree.root.position)
    const spot = this.g.standFor(at, tree.d, AXE_AT.x, AXE_AT.z)
    const pinata = this.action === 'pinata'
    this.task = { k: 'walk', to: spot.pos, yaw: spot.yaw, label: `va a ${pinata ? 'romper' : 'talar'} ${NAME[kind]}`, then: { k: 'chop', tree, t: 0, hits: 0, pinata } }
  }

  shake(kind: TreeKind) {
    const tree = this.tree(kind)
    this.collecting = false
    this.target(kind)
    if (!tree || !tree.standing) return
    const at = new THREE.Vector3().copy(tree.pushAt).add(tree.root.position)
    const spot = this.g.standFor(at, tree.d.clone().negate(), 0.5, 0)
    this.task = { k: 'walk', to: spot.pos, yaw: spot.yaw, label: `va a sacudir ${NAME[kind]}`, then: { k: 'push', tree, t: 0, shoves: 0 } }
  }

  collect() {
    this.collecting = true
    this.task = this.nextFruit() ?? { k: 'idle' }
    if (this.task.k === 'idle') this.collecting = false
  }

  reset() {
    this.fx.clear()
    for (const t of this.trees) t.restore(false)
    this.task = { k: 'idle' }
    this.collecting = false
    this.collected = 0
    this.g.pos.copy(START)
    this.g.yaw = -Math.PI / 2
    this.g.overlay = null
    this.g.wantAxe = false
  }

  private busyWith(tree: TreeRig) {
    const t = this.task
    return (t.k === 'chop' || t.k === 'finish') && t.tree === tree
  }

  /** the nearest fruit lying on the ground, and the walk to it */
  private nextFruit(): Task | null {
    let best: Piece | null = null
    let bd = Infinity
    for (const k of KINDS)
      for (const p of this.fx.fruit[k].ps) {
        if (!p.live || p.lying < 0 || p.hop || p.fade < 1) continue
        const d = p.p.distanceToSquared(this.g.pos)
        if (d < bd) [best, bd] = [p, d]
      }
    if (!best) return null
    const to = va.copy(best.p).sub(this.g.pos).setY(0)
    const dist = to.length()
    to.normalize()
    const yaw = Math.atan2(-to.z, to.x)
    const stand = best.p.clone().addScaledVector(to, -Math.min(dist, 0.5))
    stand.y = 0
    return { k: 'walk', to: stand, yaw, label: 'va por fruta', then: { k: 'pick', piece: best, t: 0, hopped: false } }
  }

  /** the next standing tree after `from` (auto-chop) */
  private nextTree(from: TreeRig | null): TreeRig | null {
    const i = from ? this.trees.indexOf(from) : -1
    for (let k = 1; k <= this.trees.length; k++) {
      const t = this.trees[(i + k) % this.trees.length]!
      if (t.standing && t.state === 'standing') return t
    }
    return null
  }

  // ── each frame ──
  update(raw: number) {
    const s = this.hub.settings
    const dt = s.playing ? Math.min(raw, 1 / 20) * s.speed : 0
    this.time += dt
    this.ctx.drops = this.action === 'alive'
    // the wind: a steady lean, and gusts that come and go, crossing the garden from the west
    for (const tree of this.trees) {
      const x = tree.root.position.x
      const tt = this.time - x / 9
      const raw = 0.5 + 0.5 * Math.sin(tt * 0.31) * Math.sin(tt * 0.17 + 1.3) + 0.15 * Math.sin(tt * 1.1)
      const gust = s.gusts * smooth(0.45, 0.95, raw)
      const bend = s.wind * (0.012 + 0.055 * gust + 0.004 * Math.sin(tt * 1.9 + x))
      this.ctx.wind = [WIND_DIR.x * bend, WIND_DIR.y * bend, gust]
      tree.update(dt, this.ctx)
    }
    const gust = this.ctx.wind[2]
    this.fx.wind.set(WIND_DIR.x, 0, WIND_DIR.y).multiplyScalar(s.wind * (0.3 + 1.3 * gust))
    this.step(dt)
    this.fx.update(dt, this.ground)
    // the readouts
    const r = this.hub.readout
    r.hits = this.tree(s.target)?.hits ?? 0
    r.collected = this.collected
    r.pieces = this.fx.live + this.trees.filter((t) => t.wood).length * 2
    r.doing = this.label()
  }

  private label() {
    const t = this.task
    switch (t.k) {
      case 'walk':
        return t.label
      case 'face':
        return t.label
      case 'chop':
        return `${t.pinata ? 'rompe' : 'tala'} ${NAME[t.tree.kind]} (${t.tree.hits}/${this.hub.settings.hits})`
      case 'finish':
      case 'back':
        return 'se aparta'
      case 'watch':
        return `mira caer ${NAME[t.tree.kind]}`
      case 'push':
        return `sacude ${NAME[t.tree.kind]}`
      case 'pick':
        return 'recoge fruta'
      case 'wait':
        return 'descansa'
      default:
        return 'descansa'
    }
  }

  /** the gardener's task, one frame of it */
  private step(dt: number) {
    const g = this.g
    const s = this.hub.settings
    const t = this.task
    g.pending += dt
    g.wantAxe = t.k === 'chop' || t.k === 'finish' || (t.k === 'walk' && t.then.k === 'chop') || t.k === 'back' || t.k === 'watch'
    if (t.k !== 'push' && t.k !== 'pick') g.overlay = null
    switch (t.k) {
      case 'idle':
        g.idle(dt)
        if (s.auto && dt > 0) this.autoNext(null)
        break
      case 'walk': {
        const done = this.walkTo(t.to, dt)
        if (done) this.task = { k: 'face', yaw: t.yaw, then: t.then, label: t.label }
        break
      }
      case 'face':
        g.idle(dt)
        if (g.turn(t.yaw, dt, 6)) this.task = t.then
        break
      case 'chop': {
        // the clip on the page's clock; each time the swing passes its impact, the tree takes the blow
        t.t += dt
        g.chop(t.t)
        const due = t.t >= CHOP_IMPACT * CHOP_PERIOD ? Math.floor((t.t - CHOP_IMPACT * CHOP_PERIOD) / CHOP_PERIOD) + 1 : 0
        while (t.hits < due) {
          t.hits++
          const last = t.tree.chop(this.ctx, t.pinata)
          if (last || !t.tree.standing) {
            this.task = { k: 'finish', tree: t.tree, t: t.t }
            break
          }
        }
        break
      }
      case 'finish': {
        // the swing plays out to its ready pose, then a step back
        t.t += dt
        g.chop(t.t)
        const ph = (t.t / CHOP_PERIOD) % 1
        if (ph > 0.97 || ph < CHOP_IMPACT - 0.1) this.task = { k: 'back', left: 1.5, then: { k: 'watch', tree: t.tree, t: 0 } }
        break
      }
      case 'back': {
        const v = 1.25
        const step = Math.min(t.left, v * dt)
        t.left -= step
        g.walk(dt, -v)
        g.pos.addScaledVector(g.forward(va), -step)
        if (t.left <= 1e-4) this.task = t.then
        break
      }
      case 'watch':
        t.t += dt
        g.idle(dt)
        if (t.tree.done && t.t > 0.8) {
          if (s.auto) this.autoNext(t.tree)
          else this.task = { k: 'idle' }
        }
        break
      case 'push': {
        g.overlay = 'push'
        g.overlayT = t.t
        g.idle(dt)
        const before = t.t
        t.t += dt
        // a shove lands at 0.35 of each 0.7 s cycle
        for (let c = 0; c < 3; c++) {
          const at = c * 0.7 + 0.245 + 0.2
          if (before < at && t.t >= at) {
            t.tree.shove(this.ctx, t.tree.d.clone().negate())
            t.shoves++
          }
        }
        if (t.t > 2.25) {
          g.overlay = null
          this.task = { k: 'back', left: 0.8, then: { k: 'idle' } }
        }
        break
      }
      case 'pick': {
        g.overlay = 'pick'
        g.overlayT = t.t
        g.idle(dt)
        t.t += dt
        if (!t.hopped && t.t > 0.4) {
          t.hopped = true
          if (t.piece.live && !t.piece.hop) {
            t.piece.hop = {
              from: t.piece.p.clone(),
              t: 0,
              to: () => this.g.local(0.25, 1.0, 0, vb),
              done: () => void this.collected++,
            }
          }
        }
        if (t.t > 0.95) {
          g.overlay = null
          const next = this.collecting ? this.nextFruit() : null
          this.task = next ?? { k: 'idle' }
          if (!next) this.collecting = false
        }
        break
      }
      case 'wait':
        t.t -= dt
        g.idle(dt)
        if (t.t <= 0) this.task = t.then()
        break
    }
    g.pos.y = this.ground(g.pos.x, g.pos.z)
    if (g.group) {
      g.group.position.copy(g.pos)
      g.group.rotation.y = g.yaw
    }
  }

  /** auto-chop: on to the next standing tree; none left, they all grow back and it goes on */
  private autoNext(from: TreeRig | null) {
    const next = this.nextTree(from)
    if (next) {
      this.fell(next.kind)
      return
    }
    if (this.action === 'pinata') {
      // the bare ones grow back on their own: wait for one
      this.task = { k: 'wait', t: 0.5, then: () => ({ k: 'idle' }) }
      return
    }
    for (const t of this.trees) if (t.state === 'felled') t.restore(true)
    this.task = { k: 'wait', t: 1.4, then: () => ({ k: 'idle' }) }
  }

  /** a step toward `to`, round the trunks and log heaps; true when there */
  private walkTo(to: THREE.Vector3, dt: number) {
    const g = this.g
    const dx = to.x - g.pos.x
    const dz = to.z - g.pos.z
    const dist = Math.hypot(dx, dz)
    const step = WALK * dt
    if (dist <= Math.max(step, 0.02)) {
      g.pos.x = to.x
      g.pos.z = to.z
      g.idle(dt)
      return dt > 0 || dist < 0.02
    }
    let mx = dx / dist
    let mz = dz / dist
    // steer round what's in the way
    for (const o of this.obstacles()) {
      const ox = o.x - g.pos.x
      const oz = o.z - g.pos.z
      const od = Math.hypot(ox, oz)
      const goalIn = Math.hypot(to.x - o.x, to.z - o.z) < o.r
      if (goalIn || od > o.r + 1.3) continue
      const ahead = (ox * mx + oz * mz) / (od || 1)
      if (od < o.r) {
        // inside: straight out
        mx -= (ox / od) * 2
        mz -= (oz / od) * 2
        continue
      }
      if (ahead <= 0) continue
      const side = Math.sign(mx * oz - mz * ox) || 1
      const w = (1 - (od - o.r) / 1.3) * 1.6 * ahead
      mx += (oz / od) * side * w
      mz += (-ox / od) * side * w
    }
    const ml = Math.hypot(mx, mz) || 1
    mx /= ml
    mz /= ml
    g.turn(Math.atan2(-mz, mx), dt, 9)
    g.pos.x += mx * step
    g.pos.z += mz * step
    g.walk(dt, WALK)
    return false
  }

  private obstacles() {
    const out: { x: number; z: number; r: number }[] = []
    for (const t of this.trees) {
      const b = t.worldOf(t.base, va)
      if (t.state !== 'felled' && t.state !== 'popping') out.push({ x: b.x, z: b.z, r: t.R + 0.4 })
      else out.push({ x: b.x, z: b.z, r: t.R + 0.3 })
      const h = t.heap
      if (h) out.push({ x: h.x, z: h.z, r: 0.9 })
    }
    return out
  }
}

