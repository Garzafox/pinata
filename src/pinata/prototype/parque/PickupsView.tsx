// PROTOTYPE — what lies about the park, drawn in paper (docs/pinata-logic-and-behaviour.md, decisions 33 and 46): the
// pickups near the gardener, the food on the ground, and everything in flight (shaken fruit falling, a picked-up food
// hopping to the hand, a throw arcing out), each item kind one instanced mesh of its piece (foodPieces.ts), turned by a
// hash of its id so no two lie alike. And whatever is in the gardener's hand, carried by the hand bone (the bat seated
// in the fist as the axe is, ../arboles/axe.ts AXE_GRIP).
import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { AXE_GRIP } from '../arboles/axe'
import type { GardenerState } from '../jardin/gardener'
import { ITEMS, type ItemKey } from '../mundo/items'
import { at } from '../mundo/motion'
import { SCALE, foodPiece } from './foodPieces'
import type { FaunaGame } from './faunaGame'

/** how far round the gardener pickups are drawn (m), and the most of one kind drawn at once */
export const SHOWN = 30
const CAP = 64
/** the held piece in the hand bone's frame: a little down the hand and out of the palm, a touch smaller */
const IN_HAND = { position: new THREE.Vector3(0.02, -0.07, 0.03), scale: 0.8 }

const turn = (id: string) => {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0
  return ((h >>> 0) % 628) / 100
}

export function PickupsView({ game, gardener, ground }: { game: FaunaGame; gardener: GardenerState; ground: (x: number, z: number) => number }) {
  const meshes = useMemo(
    () =>
      Object.fromEntries(
        ITEMS.map((k) => {
          const p = foodPiece(k)
          const m = new THREE.InstancedMesh(p.geometry, p.material, CAP)
          m.frustumCulled = false
          m.count = 0
          m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
          return [k, m]
        }),
      ) as Record<ItemKey, THREE.InstancedMesh>,
    [],
  )
  useEffect(() => () => Object.values(meshes).forEach((m) => m.dispose()), [meshes])
  const scratch = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), p: new THREE.Vector3(), s: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0) }), [])

  useFrame(() => {
    const { pickups, sim, feeding } = game
    const counts = Object.fromEntries(ITEMS.map((k) => [k, 0])) as Record<ItemKey, number>
    const put = (item: ItemKey, id: string, x: number, y: number, z: number) => {
      const n = counts[item]
      if (n >= CAP) return
      const { m, q, p, s, up } = scratch
      m.compose(p.set(x, y, z), q.setFromAxisAngle(up, turn(id)), s.setScalar(SCALE[item]))
      meshes[item].setMatrixAt(n, m)
      counts[item] = n + 1
    }
    const g = gardener.pos
    for (const q of pickups.near(g.x, g.z, SHOWN)) if (q.item !== 'carta' && !feeding.hidden.has(q.id)) put(q.item, q.id, q.x, ground(q.x, q.z) + (q.y ?? 0), q.z)
    // untagged food only: the comedero's maíz is in its trough, a raided crop still growing where it is
    for (const f of sim.groundFood) if (!feeding.hiddenFood.has(f.id) && !f.tag) put(f.food, `g${f.id}`, f.x, ground(f.x, f.z), f.z)
    for (const f of feeding.flights) {
      const w = at(f.flight)
      put(f.item, f.id, w.x, w.y, w.z)
    }
    for (const k of ITEMS) {
      meshes[k].count = counts[k]
      meshes[k].instanceMatrix.needsUpdate = true
    }
  })

  return (
    <group userData={{ perf: 'pieces' }}>
      {ITEMS.map((k) => (
        <primitive key={k} object={meshes[k]} />
      ))}
      <HeldItem game={game} gardener={gardener} />
    </group>
  )
}

/** the piece for what's in the hand, handed to the gardener to carry (GardenerState.hold) */
function HeldItem({ game, gardener }: { game: FaunaGame; gardener: GardenerState }) {
  const held = useMemo(() => ({ item: null as ItemKey | null, mesh: null as THREE.Mesh | null }), [])
  useFrame(() => {
    const item = game.feeding.shown
    if (item === held.item) return
    held.item = item
    if (!item) {
      held.mesh = null
      gardener.hold = null
      return
    }
    const p = foodPiece(item)
    const mesh = new THREE.Mesh(p.geometry, p.material)
    if (item === 'bate') {
      mesh.position.set(...AXE_GRIP.position)
      mesh.rotation.set(...AXE_GRIP.rotation)
    } else {
      mesh.position.copy(IN_HAND.position)
      mesh.scale.setScalar(SCALE[item] * IN_HAND.scale)
    }
    held.mesh = mesh
    gardener.hold = mesh
  })
  useEffect(
    () => () => {
      gardener.hold = null
    },
    [gardener],
  )
  return null
}
