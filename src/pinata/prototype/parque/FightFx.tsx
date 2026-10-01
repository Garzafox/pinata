// PROTOTYPE — what a fight looks like (docs/pinata-logic-and-behaviour.md, decisions 91, 99 and 105): each strike the
// bat lands throws paper scraps in the piñata's colours and a puff of confetti from where it met; a burst is the shared
// burst for every kind, the paper body breaking into a spray of its scraps with a cloud of confetti; and the candy it
// spilled lies about in twisted paper wrappers, bobbing, until it's picked up or gone. One pool of paper bits (an
// instanced square each, coloured per instance) and one instanced candy, fed by the game's `fx` queue and its candies.
import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { PinataKey } from '../fauna/pinatas'
import type { FaunaGame } from './faunaGame'

/** each kind's paper, for its scraps */
const PAPER: Record<PinataKey, string[]> = {
  conejo: ['#f4efe8', '#f2b8c6', '#b9b2a8', '#ffffff'],
  gallo: ['#d7263d', '#ff9a14', '#f2c94c', '#2f7a3a'],
  venado: ['#a86a3c', '#e8cfa2', '#6b4226', '#f4efe8'],
  monarca: ['#ff8a1e', '#1d1a18', '#f4efe8', '#ffb347'],
  cerdo: ['#f5a9b8', '#e8849a', '#ffd1dc', '#c86b7e'],
  ajolote: ['#ffb3c7', '#ff85a8', '#f4efe8', '#d95f86'],
  tortuga: ['#5f9a3a', '#3f7a2c', '#c9a36b', '#8fbf5a'],
}
/** fiesta confetti */
const CONFETTI = ['#ff6fa8', '#2bb5e5', '#f2c94c', '#7bd65c', '#b86bff', '#ff9a14']
/** candy wrappers (Candy.paper) */
const WRAPPERS = ['#ff4f8b', '#2bb5e5', '#f2c94c', '#7bd65c']

/** a candy's size, from its built one */
const CANDY_SIZE = new THREE.Vector3(1.4, 1.4, 1.4)
/** the most bits at once, and gravity on them (m/s²) */
const BITS = 480
const G = 7

interface Bit {
  p: THREE.Vector3
  v: THREE.Vector3
  spin: THREE.Vector3
  rot: THREE.Euler
  life: number
  max: number
  size: number
}

/** a wrapped candy: a round sweet, its wrapper twisted into a bow either side */
function candyGeometry(): THREE.BufferGeometry {
  const sweet = new THREE.SphereGeometry(0.05, 10, 8)
  sweet.scale(1.3, 0.9, 0.9)
  const ends = [-1, 1].map((s) => {
    const c = new THREE.ConeGeometry(0.045, 0.06, 6)
    c.rotateZ((s * Math.PI) / 2)
    c.translate(s * 0.095, 0, 0)
    return c
  })
  const g = mergeGeometries([sweet.toNonIndexed(), ...ends.map((e) => e.toNonIndexed())])!
  g.translate(0, 0.05, 0)
  return g
}

export function FightFx({ game }: { game: FaunaGame }) {
  const bits = useMemo(() => {
    const geo = new THREE.PlaneGeometry(1, 1)
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.9 }), BITS)
    mesh.frustumCulled = false
    mesh.count = 0
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(BITS * 3), 3)
    return mesh
  }, [])
  const candies = useMemo(() => {
    const mesh = new THREE.InstancedMesh(candyGeometry(), new THREE.MeshStandardMaterial({ roughness: 0.55 }), 256)
    mesh.frustumCulled = false
    mesh.count = 0
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(256 * 3), 3)
    return mesh
  }, [])
  useEffect(
    () => () => {
      for (const m of [bits, candies]) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
        m.dispose()
      }
    },
    [bits, candies],
  )
  const s = useMemo(() => ({ live: [] as (Bit & { color: THREE.Color })[], m: new THREE.Matrix4(), q: new THREE.Quaternion(), p: new THREE.Vector3(), sc: new THREE.Vector3(), c: new THREE.Color(), t: 0 }), [])

  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.1)
    s.t += dt
    // new strikes: scraps and confetti from where the bat met (a burst: many more, flung wider)
    for (const f of game.fx.splice(0)) {
      const burst = f.what === 'burst'
      const n = burst ? 90 : f.what === 'fled' ? 6 : 16
      for (let i = 0; i < n && s.live.length < BITS; i++) {
        const confetti = i % 3 === 0
        const colors = confetti ? CONFETTI : PAPER[f.kind]
        const a = Math.random() * Math.PI * 2
        const out = (burst ? 2.5 : 1.2) * (0.4 + Math.random())
        s.live.push({
          p: new THREE.Vector3(f.x + (Math.random() - 0.5) * 0.3, f.y + (Math.random() - 0.3) * (burst ? 0.5 : 0.2), f.z + (Math.random() - 0.5) * 0.3),
          v: new THREE.Vector3(Math.cos(a) * out, (burst ? 3 : 1.8) * (0.5 + Math.random()), Math.sin(a) * out),
          spin: new THREE.Vector3(Math.random() * 12 - 6, Math.random() * 12 - 6, Math.random() * 12 - 6),
          rot: new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6),
          life: 0,
          max: (burst ? 1.4 : 0.7) + Math.random() * 0.4,
          size: confetti ? 0.03 + Math.random() * 0.02 : (burst ? 0.07 : 0.05) + Math.random() * 0.05,
          color: new THREE.Color(colors[Math.floor(Math.random() * colors.length)]!),
        })
      }
    }
    const ground = game.feeding.game.ground
    s.live = s.live.filter((b) => (b.life += dt) < b.max)
    s.live.forEach((b, i) => {
      b.v.y -= G * dt
      // paper flutters: it's slowed by the air, the more so falling
      b.v.multiplyScalar(1 - Math.min(0.9, dt * (b.v.y < 0 ? 2.5 : 0.8)))
      b.p.addScaledVector(b.v, dt)
      const floor = ground(b.p.x, b.p.z) + 0.01
      if (b.p.y < floor) {
        b.p.y = floor
        b.v.set(0, 0, 0)
      } else b.rot.set(b.rot.x + b.spin.x * dt, b.rot.y + b.spin.y * dt, b.rot.z + b.spin.z * dt)
      // shrinking away over its last third
      const k = Math.min(1, (b.max - b.life) / (b.max / 3))
      s.m.compose(b.p, s.q.setFromEuler(b.rot), s.sc.setScalar(b.size * k))
      bits.setMatrixAt(i, s.m)
      bits.setColorAt(i, b.color)
    })
    // uploaded only while there's something to draw (and once more when the last bit goes)
    const drawn = s.live.length > 0 || bits.count > 0
    bits.count = s.live.length
    if (drawn) {
      bits.instanceMatrix.needsUpdate = true
      if (bits.instanceColor) bits.instanceColor.needsUpdate = true
    }
    // the candy lying about: bobbing and turning, each in its wrapper
    const list = game.fight.candies.list
    const n = Math.min(list.length, 256)
    for (let i = 0; i < n; i++) {
      const c = list[i]!
      const y = ground(c.x, c.z) + 0.03 + Math.sin(s.t * 3 + c.id) * 0.025
      s.m.compose(s.p.set(c.x, y, c.z), s.q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, s.t * 1.5 + c.id), CANDY_SIZE)
      candies.setMatrixAt(i, s.m)
      candies.setColorAt(i, s.c.set(WRAPPERS[c.paper % WRAPPERS.length]!))
    }
    const lying = n > 0 || candies.count > 0
    candies.count = n
    if (lying) {
      candies.instanceMatrix.needsUpdate = true
      if (candies.instanceColor) candies.instanceColor.needsUpdate = true
    }
  })
  return (
    <group userData={{ perf: 'fight' }}>
      <primitive object={bits} />
      <primitive object={candies} />
    </group>
  )
}
