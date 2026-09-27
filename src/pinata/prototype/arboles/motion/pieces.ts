// PROTOTYPE — what falls off the trees (/prototype/arboles?action=…): leaf chips, fruit, confetti and wood chips, each
// kind drawn as one pooled InstancedMesh (reusing the oldest when full). Each piece flies by its own rule:
//   leaf      puffs out fast, then slows to a flutter: swinging side to side as it sinks, tilting with the swing,
//             turning slowly; lands flat
//   confetti  the same, lighter and quicker, tumbling end over end
//   fruit     falls, tumbling, bounces a little and rolls to a stop, lying as it grew to lie
//   wood      a chip off the trunk: flies out, drops, a small bounce
// On the ground each lies a while, then shrinks away. A fruit can be picked up: it hops up into the gardener's arms.
import * as THREE from 'three'
import { type ChipStyle, FIESTA, WOOD, confetti, fruit, leafChip } from '../pieces'
import { KINDS, type TreeBuilt, type TreeKind } from '../types'

export type Mode = 'leaf' | 'confetti' | 'fruit' | 'wood'

interface Rule {
  /** gravity's pull (m/s²); for a piece the air holds up (drag > 0), how fast it sinks (m/s) */
  g: number
  /** how fast the air takes the velocity to the flutter's (1/s); 0 = ballistic */
  drag: number
  /** the flutter: side to side (m/s at its fastest), how quickly (rad/s), and the tilt it swings with (rad) */
  sway: number
  swayW: number
  tilt: number
  /** tumbling end over end (rad/s, most) */
  tumble: number
  /** bounce: the kept share of the fall speed */
  bounce: number
  /** lying on the ground (s) before it shrinks away */
  rest: number
  /** lift off the ground as it lies (m) */
  lift: number
}

const RULES: Record<Mode, Rule> = {
  leaf: { g: 0.85, drag: 3.2, sway: 0.9, swayW: 3.2, tilt: 0.75, tumble: 0.5, bounce: 0, rest: 9, lift: 0.006 },
  confetti: { g: 1.0, drag: 2.6, sway: 0.8, swayW: 6.5, tilt: 1.1, tumble: 9, bounce: 0, rest: 7, lift: 0.004 },
  fruit: { g: 9.8, drag: 0, sway: 0, swayW: 0, tilt: 0, tumble: 7, bounce: 0.36, rest: 24, lift: 0.004 },
  wood: { g: 9.8, drag: 0, sway: 0, swayW: 0, tilt: 0, tumble: 16, bounce: 0.25, rest: 5, lift: 0.004 },
}

export interface Piece {
  live: boolean
  p: THREE.Vector3
  v: THREE.Vector3
  /** flying: the tumble so far; lying: the rest pose */
  q: THREE.Quaternion
  spin: THREE.Vector3
  yaw: number
  yawRate: number
  /** the flutter's side (unit, in the ground plane) and phase */
  side: THREE.Vector2
  phase: number
  scale: number
  /** growing in (0…1) as it's shaken loose, so it doesn't pop into being */
  born: number
  /** time lying (−1 flying) and how long it will before shrinking; `fade` shrinks it (1 → 0) */
  lying: number
  rest: number
  fade: number
  age: number
  color: THREE.Color
  /** being picked up: from where, over how long so far; `to` is read each frame (the gardener's arms) */
  hop: { from: THREE.Vector3; t: number; to: () => THREE.Vector3; done: () => void } | null
  /** the order it was spawned in: the oldest is reused when the pool is full */
  n: number
}

const e = new THREE.Euler()
const qa = new THREE.Quaternion()
const qb = new THREE.Quaternion()
const va = new THREE.Vector3()
const ONE = new THREE.Vector3(1, 1, 1)
const mat = new THREE.Matrix4()
const UP = new THREE.Vector3(0, 1, 0)

/** a piece's meshes as pooled instances */
export class Pool {
  readonly meshes: THREE.InstancedMesh[]
  readonly ps: Piece[]
  private serial = 0
  constructor(
    readonly built: TreeBuilt,
    readonly cap: number,
    readonly mode: Mode,
    readonly size: number,
    shadow: boolean,
    readonly owned: boolean,
  ) {
    this.meshes = built.meshes.map((m) => {
      const im = new THREE.InstancedMesh(m.geometry, m.material, cap)
      im.count = 0
      im.castShadow = shadow
      im.receiveShadow = true
      im.frustumCulled = false
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      im.setColorAt(0, new THREE.Color(1, 1, 1))
      im.instanceColor!.setUsage(THREE.DynamicDrawUsage)
      return im
    })
    this.ps = Array.from({ length: cap }, () => ({
      live: false,
      p: new THREE.Vector3(),
      v: new THREE.Vector3(),
      q: new THREE.Quaternion(),
      spin: new THREE.Vector3(),
      yaw: 0,
      yawRate: 0,
      side: new THREE.Vector2(1, 0),
      phase: 0,
      scale: 1,
      born: 1,
      lying: -1,
      rest: 1,
      fade: 1,
      age: 0,
      color: new THREE.Color(1, 1, 1),
      hop: null,
      n: 0,
    }))
  }

  /** a free piece, or the oldest one */
  private take(): Piece {
    let oldest = this.ps[0]!
    for (const p of this.ps) {
      if (!p.live) return p
      if (p.n < oldest.n && !p.hop) oldest = p
    }
    return oldest
  }

  spawn(at: THREE.Vector3, v: THREE.Vector3, { scale = 1, color, rest, born = 1 }: { scale?: number; color?: THREE.Color; rest?: number; born?: number } = {}): Piece {
    const r = RULES[this.mode]
    const p = this.take()
    p.live = true
    p.n = this.serial++
    p.p.copy(at)
    p.v.copy(v)
    p.q.setFromEuler(e.set(Math.random() * 6.3, Math.random() * 6.3, Math.random() * 6.3))
    if (this.mode === 'leaf') p.q.identity()
    p.spin.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(r.tumble * (0.4 + 0.6 * Math.random()))
    p.yaw = Math.random() * Math.PI * 2
    p.yawRate = (Math.random() - 0.5) * 2.4
    const a = Math.random() * Math.PI * 2
    p.side.set(Math.cos(a), Math.sin(a))
    p.phase = Math.random() * Math.PI * 2
    p.scale = this.size * scale
    p.born = born
    p.lying = -1
    p.rest = (rest ?? r.rest) * (0.75 + 0.5 * Math.random())
    p.fade = 1
    p.age = 0
    p.hop = null
    if (color) p.color.copy(color)
    else p.color.setRGB(1, 1, 1)
    return p
  }

  clear() {
    for (const p of this.ps) {
      p.live = false
      p.hop = null
    }
  }

  get live() {
    let n = 0
    for (const p of this.ps) if (p.live) n++
    return n
  }

  update(dt: number, ground: (x: number, z: number) => number, wind: THREE.Vector3) {
    if (dt <= 0) return
    const r = RULES[this.mode]
    for (const p of this.ps) {
      if (!p.live) continue
      p.age += dt
      if (p.born < 1) p.born = Math.min(1, p.born + dt * 5)
      if (p.hop) {
        // picked up: an arc up into the gardener's arms, shrinking as it goes in
        const h = p.hop
        h.t += dt / 0.42
        const to = h.to()
        const k = Math.min(1, h.t)
        p.p.lerpVectors(h.from, to, k)
        p.p.y += Math.sin(k * Math.PI) * 0.7
        p.q.multiply(qa.setFromEuler(e.set(dt * 7, dt * 3, 0)))
        p.fade = 1 - k * k
        if (h.t >= 1) {
          p.live = false
          p.hop = null
          h.done()
        }
        continue
      }
      if (p.lying >= 0) {
        p.lying += dt
        if (p.lying > p.rest) p.fade -= dt / 0.9
        if (p.fade <= 0) p.live = false
        continue
      }
      if (p.age > 30) {
        p.live = false
        continue
      }
      if (r.drag > 0) {
        // the air: the velocity pulled toward the flutter's, which sinks (faster through the bottom of each swing)
        // and swings side to side, carried by the wind
        const ph = p.age * r.swayW + p.phase
        const sw = Math.cos(ph) * r.sway
        const k = 1 - Math.exp(-r.drag * dt)
        p.v.x += (wind.x + p.side.x * sw - p.v.x) * k
        p.v.z += (wind.z + p.side.y * sw - p.v.z) * k
        p.v.y += (-r.g * (0.6 + 0.8 * Math.abs(Math.sin(ph))) - p.v.y) * k
      } else p.v.y -= r.g * dt
      p.p.addScaledVector(p.v, dt)
      p.yaw += p.yawRate * dt
      if (r.tumble) p.q.multiply(qa.setFromEuler(e.set(p.spin.x * dt, p.spin.y * dt, p.spin.z * dt)))
      const gy = ground(p.p.x, p.p.z) + r.lift
      if (p.p.y <= gy) {
        p.p.y = gy
        if (r.bounce > 0 && -p.v.y > 1.2) {
          // bounce, losing most of it; the tumble slows; a roll along the ground
          p.v.y = -p.v.y * r.bounce
          p.v.x *= 0.55
          p.v.z *= 0.55
          p.spin.multiplyScalar(0.5)
        } else {
          // lie down as it grew (flat on the ground), keeping the way it faces
          p.lying = 0
          p.v.set(0, 0, 0)
          va.set(1, 0, 0).applyQuaternion(this.mode === 'leaf' ? qb.setFromAxisAngle(UP, p.yaw) : p.q)
          const yaw = Math.atan2(-va.z, va.x)
          p.q.setFromAxisAngle(UP, yaw).multiply(qa.setFromEuler(e.set((Math.random() - 0.5) * 0.12, 0, (Math.random() - 0.5) * 0.12)))
        }
      }
    }
  }

  /** the instances, from the pieces */
  write() {
    const r = RULES[this.mode]
    let n = 0
    for (const p of this.ps) {
      if (!p.live) continue
      let q = p.q
      if (this.mode === 'leaf' && p.lying < 0 && !p.hop) {
        // a leaf: turned by its yaw, tilted with its swing about the side it swings along
        const sw = Math.sin(p.age * r.swayW + p.phase) * r.tilt
        qb.setFromAxisAngle(UP, p.yaw)
        va.set(-p.side.y, 0, p.side.x)
        q = qb.premultiply(qa.setFromAxisAngle(va, sw)).multiply(p.q)
      }
      const s = p.scale * p.fade * (p.born * (2 - p.born))
      mat.compose(p.p, q, va.copy(ONE).multiplyScalar(Math.max(s, 1e-4)))
      for (const m of this.meshes) {
        m.setMatrixAt(n, mat)
        m.setColorAt(n, p.color)
      }
      n++
    }
    for (const m of this.meshes) {
      m.count = n
      m.instanceMatrix.needsUpdate = true
      if (m.instanceColor) m.instanceColor.needsUpdate = true
    }
  }

  dispose() {
    for (const m of this.meshes) m.dispose()
    if (this.owned)
      for (const m of this.built.meshes) {
        m.geometry.dispose()
        m.material.dispose()
      }
  }
}

/**
 * Lets the fruit's paper take an instance colour (tileMaterial paints its regions over the colour, so the tint goes
 * on after): the unripe fruit hang greener and paler.
 */
function tintable<M extends THREE.Material>(m: M): M {
  const base = m.onBeforeCompile.bind(m)
  const key = m.customProgramCacheKey.bind(m)
  m.onBeforeCompile = (shader, renderer) => {
    base(shader, renderer)
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      #if defined( USE_INSTANCING_COLOR )
        diffuseColor.rgb *= vColor;
      #endif`,
    )
  }
  m.customProgramCacheKey = () => `${key()}-tint`
  return m
}

/** each kind's fruit, drawn bigger than life so it reads from where you stand */
export const FRUIT_SCALE: Record<TreeKind, number> = { sabino: 3.2, encino: 3.2, anacahuita: 3.8, paloVerde: 3.4 }
/** a leaf chip's size, per style (the chips are the canopy's own pieces, true size) */
const CHIP_SCALE: Record<ChipStyle, number> = { A: 0.85, C: 1.1, D: 1, F: 1 }

/** all the pools of one style's trees: leaf chips and fruit per kind, confetti, wood chips */
export class Fx {
  leaves: Record<TreeKind, Pool>
  fruit: Record<TreeKind, Pool>
  confetti: Pool
  wood: Pool
  group = new THREE.Group()
  /** the fruit's own pieces (shared by the trees' hanging fruit) */
  fruitBuilt: Record<TreeKind, TreeBuilt>
  wind = new THREE.Vector3()

  constructor(chips: (kind: TreeKind) => ChipStyle) {
    const one = <T>(f: (k: TreeKind) => T) => Object.fromEntries(KINDS.map((k) => [k, f(k)])) as Record<TreeKind, T>
    this.leaves = one((k) => new Pool(leafChip(chips(k), k), 400, 'leaf', CHIP_SCALE[chips(k)], true, true))
    this.fruitBuilt = one((k) => {
      const b = fruit(k)
      for (const m of b.meshes) tintable(m.material)
      return b
    })
    this.fruit = one((k) => new Pool(this.fruitBuilt[k], 160, 'fruit', FRUIT_SCALE[k], true, true))
    this.confetti = new Pool(confetti(0.11), 700, 'confetti', 1, false, true)
    this.wood = new Pool(confetti(0.1), 300, 'wood', 1, true, true)
    for (const p of this.pools()) for (const m of p.meshes) this.group.add(m)
    this.group.userData.perf = 'pieces'
  }

  pools(): Pool[] {
    return [...KINDS.map((k) => this.leaves[k]), ...KINDS.map((k) => this.fruit[k]), this.confetti, this.wood]
  }

  update(dt: number, ground: (x: number, z: number) => number) {
    for (const p of this.pools()) {
      p.update(dt, ground, this.wind)
      p.write()
    }
  }

  get live() {
    return this.pools().reduce((n, p) => n + p.live, 0)
  }

  clear() {
    for (const p of this.pools()) p.clear()
  }

  confettiColor(i: number) {
    return new THREE.Color(FIESTA[i % FIESTA.length]!)
  }

  woodColor(kind: TreeKind) {
    const w = WOOD[kind]
    const all = [w.sap, w.sap, w.sap, w.heart, w.bark[0]!]
    return new THREE.Color(all[Math.floor(Math.random() * all.length)]!)
  }

  dispose() {
    for (const p of this.pools()) p.dispose()
  }
}
