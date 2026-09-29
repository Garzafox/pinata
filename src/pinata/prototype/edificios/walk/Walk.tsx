// PROTOTYPE — walk mode's scene side, inside the stage's <Physics>: loads the building's blueprint, puts its colliders
// (./colliders.ts) and the walker's capsule (./walker.ts) in the Rapier world, finds its rides (./rides.ts) and draws
// their cabins (./cabin.ts). Each frame the rides go first (a carried gardener is placed with its cabin), then the
// walker (the keys, the jump, gravity, the character controller; it puppets the gardener), and the HUD gets its prompt.
// Space boards in a cabin's boarding zone, and jumps anywhere else. In a room (the conveyor's head house) the orbit is
// held close, so the camera stays inside with the gardener. The page's Walk button waits for `onReady` (the physics'
// WASM and the colliders), and the page stays usable meanwhile.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useAfterPhysicsStep, useBeforePhysicsStep, useRapier } from '@react-three/rapier'
import type * as THREE from 'three'
import type { GardenerState } from '../../jardin/gardener'
import { BODIES, type Outfit, strideOf } from '../../vestidor/outfit'
import type { Intro } from '../fx/intro'
import type { BuildingKey } from '../types'
import { type CabinMaterials, cabinGeometry } from './cabin'
import { collidersFor } from './colliders'
import { RIDES, type RideDef, type Rides } from './rides'
import { WALK, type Walker } from './walker'
import { BLUEPRINTS } from './world'

type Controls = { minDistance: number; maxDistance: number; target: THREE.Vector3; update: () => void }

export function WalkLayer({
  building,
  gardener,
  walker,
  rides,
  active,
  speed,
  intro,
  materials,
  controls,
  outfit,
  onPrompt,
  onReady,
}: {
  building: BuildingKey
  gardener: GardenerState
  walker: Walker
  rides: Rides
  /** walk mode: the keys walk, Space jumps or boards, the room camera applies */
  active: boolean
  speed: number
  intro: Intro
  materials: CabinMaterials
  controls: React.RefObject<unknown>
  outfit: Outfit
  onPrompt: (text: string) => void
  onReady: (ready: boolean) => void
}) {
  const { world, rapier } = useRapier()
  const [defs, setDefs] = useState<RideDef[]>([])
  useEffect(() => {
    let live = true
    BLUEPRINTS[building]()
      .then((parts) => {
        if (!live) return
        const t0 = performance.now()
        const cols = collidersFor(parts)
        const t1 = performance.now()
        walker.build(world, rapier, cols)
        walker.place(gardener.pos.x, gardener.pos.y, gardener.pos.z)
        const d = RIDES[building]?.(parts, walker) ?? []
        rides.setDefs(d)
        setDefs(d)
        onReady(true)
        if (import.meta.env.DEV) console.info(`[edificios walk] ${walker.colliderCount} colliders (${Object.entries(walker.counts).map(([k, n]) => `${n} ${k}`).join(', ')}) from ${parts.length} parts in ${Math.round(t1 - t0)} + ${Math.round(performance.now() - t1)} ms, ${d.length} rides`)
      })
      .catch((e: Error) => console.warn(`[edificios walk] ${e.message}`))
    return () => {
      live = false
      onReady(false)
      walker.dispose()
    }
  }, [building, world, rapier, walker, rides, gardener, onReady])
  const geos = useMemo(() => defs.map(cabinGeometry), [defs])
  useEffect(
    () => () => {
      for (const g of geos) {
        g.paper.dispose()
        g.glass.dispose()
      }
    },
    [geos],
  )
  const cabins = useRef<(THREE.Group | null)[]>([])

  // the keys: WASD / arrows / Shift to the walker; Space boards in a boarding zone, jumps anywhere else
  useEffect(() => {
    const typing = () => document.activeElement instanceof HTMLInputElement
    const down = (e: KeyboardEvent) => {
      if (typing()) return
      walker.key(e.key.toLowerCase(), true)
      if (!active || e.code !== 'Space') return
      e.preventDefault()
      if (e.repeat) return
      if (!walker.airborne && rides.zone()) rides.press()
      else walker.wantJump = true
    }
    const up = (e: KeyboardEvent) => walker.key(e.key.toLowerCase(), false)
    const clear = () => walker.clearKeys()
    addEventListener('keydown', down)
    addEventListener('keyup', up)
    addEventListener('blur', clear)
    return () => {
      removeEventListener('keydown', down)
      removeEventListener('keyup', up)
      removeEventListener('blur', clear)
    }
  }, [active, rides, walker])

  // the physics step's cost (the page's perf report)
  const stepAt = useRef(0)
  const stepMs = useRef({ last: 0, mean: 0 })
  useBeforePhysicsStep(() => void (stepAt.current = performance.now()))
  useAfterPhysicsStep(() => {
    const ms = performance.now() - stepAt.current
    stepMs.current.last = ms
    stepMs.current.mean += (ms - stepMs.current.mean) * 0.05
  })

  // the rides first (they place a carried gardener), then the walker; the cabins drawn where they are
  const camera = useThree((st) => st.camera)
  const stride = WALK * BODIES[outfit.body].size[1] * strideOf(outfit)
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.1)
    rides.update(dt, speed)
    if (rides.hop || rides.riding >= 0) walker.carry(gardener.pos)
    else walker.update(dt, speed, active, camera, gardener, stride)
    cabins.current.forEach((g, i) => {
      const d = rides.defs[i]
      if (!g || !d) return
      const c = rides.cabinAt(i)
      g.position.set(c[0], c[1], c[2])
      g.rotation.y = Math.atan2(d.uphill[0], d.uphill[1])
      g.visible = intro.mode === 'off'
    })
  }, -1)
  // … the prompt, and the room camera (after Follow has moved the camera)
  const said = useRef('')
  const room = useRef(false)
  useFrame(() => {
    const text = active ? rides.prompt : ''
    if (text !== said.current) onPrompt((said.current = text))
    const c = controls.current as Controls | null
    const p = gardener.pos
    const r = active && rides.riding < 0 && !rides.hop ? walker.rooms.find((q) => {
      const dx = p.x - q.cx
      const dz = p.z - q.cz
      return Math.abs(p.y - q.base) < 0.5 && Math.abs(dx * q.ux + dz * q.uz) < q.hu && Math.abs(-dx * q.uz + dz * q.ux) < q.hv
    }) : undefined
    if (c && !!r !== room.current) {
      room.current = !!r
      c.minDistance = r ? 0.6 : 2.5
      c.maxDistance = r ? 3.4 : 18
      if (r) {
        // up under the eaves, on the room's far side from the gardener, looking down at it
        let dx = r.cx - p.x
        let dz = r.cz - p.z
        const l = Math.hypot(dx, dz)
        ;[dx, dz] = l > 0.3 ? [dx / l, dz / l] : [r.ux, r.uz]
        camera.position.set(p.x + dx * 1.8, r.eaves - 0.35, p.z + dz * 1.8)
        c.target.set(p.x, r.base + 1, p.z)
      }
    }
    if (c && r) {
      // the camera stays inside the room's walls
      const dx = camera.position.x - r.cx
      const dz = camera.position.z - r.cz
      const u = Math.max(-r.hu + 0.35, Math.min(r.hu - 0.35, dx * r.ux + dz * r.uz))
      const v = Math.max(-r.hv + 0.35, Math.min(r.hv - 0.35, -dx * r.uz + dz * r.ux))
      camera.position.set(r.cx + r.ux * u - r.uz * v, Math.max(r.base + 0.8, Math.min(r.eaves - 0.3, camera.position.y)), r.cz + r.uz * u + r.ux * v)
      c.update()
    }
  })

  // dev: window.__walk, to teleport the gardener and read the walker
  useEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as { __walk?: unknown }
    w.__walk = {
      gardener,
      walker,
      /** (the older scripts wait on world.ready) */
      world: walker,
      rides,
      teleport: (x: number, z: number, y = 0) => {
        walker.place(x, y, z)
        gardener.pos.set(x, walker.feet, z)
      },
      info: () => ({
        pos: gardener.pos.toArray().map((v) => Math.round(v * 100) / 100),
        feet: Math.round(walker.feet * 100) / 100,
        gy: Math.round(gardener.pos.y * 1000) / 1000,
        grounded: walker.grounded,
        air: walker.air?.phase ?? null,
        stair: walker.stair?.id ?? null,
        hits: [...new Set(walker.hits)],
        /** the body overlapping something (it never should) */
        inside: !walker.fits(gardener.pos.x, gardener.pos.z, walker.feet + 0.02),
        riding: rides.riding,
        hop: !!rides.hop,
        u: rides.u.slice(),
        prompt: rides.prompt,
      }),
      perf: () => ({ colliders: walker.colliderCount, counts: walker.counts, controllerMs: walker.cost, stepMs: stepMs.current }),
    }
  }, [gardener, walker, rides])

  return (
    <group userData={{ perf: 'rides' }}>
      {defs.map((d, i) => (
        <group key={d.id} ref={(g) => void (cabins.current[i] = g)}>
          <mesh geometry={geos[i]!.paper} material={materials.paper} castShadow receiveShadow />
          <mesh geometry={geos[i]!.glass} material={materials.glass} />
        </group>
      ))}
    </group>
  )
}
