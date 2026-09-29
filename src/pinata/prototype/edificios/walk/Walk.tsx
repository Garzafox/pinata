// PROTOTYPE — walk mode's scene side: loads the building's blueprint into the walkable world (./world.ts) and its
// rides (./rides.ts), draws the ride cabins (./cabin.ts), and each frame runs the rides (before the gardener moves, so
// a carried gardener is drawn where its cabin is), keeps the walker's level in step with the gardener (after it
// moves), hides the cabins while an intro plays, and hands the HUD its prompt. Space jumps (the gardener's `jump`),
// or boards in a cabin's boarding zone. In a room (the conveyor's
// head house) the orbit is held close, so the camera stays inside with the gardener.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import type * as THREE from 'three'
import type { GardenerState } from '../../jardin/gardener'
import type { Intro } from '../fx/intro'
import type { BuildingKey } from '../types'
import { type CabinMaterials, cabinGeometry } from './cabin'
import { RIDES, type RideDef, type Rides } from './rides'
import { BLUEPRINTS, type WalkWorld } from './world'

type Controls = { minDistance: number; maxDistance: number; target: THREE.Vector3; update: () => void }

export function WalkLayer({
  building,
  gardener,
  world,
  rides,
  active,
  speed,
  intro,
  materials,
  controls,
  onPrompt,
}: {
  building: BuildingKey
  gardener: GardenerState
  world: WalkWorld
  rides: Rides
  /** walk mode: Space boards, the room camera applies */
  active: boolean
  speed: number
  intro: Intro
  materials: CabinMaterials
  controls: React.RefObject<unknown>
  onPrompt: (text: string) => void
}) {
  const [defs, setDefs] = useState<RideDef[]>([])
  useEffect(() => {
    let live = true
    BLUEPRINTS[building]()
      .then((parts) => {
        if (!live) return
        const t0 = performance.now()
        world.setParts(parts)
        world.place(gardener.pos.x, gardener.pos.y, gardener.pos.z)
        const d = RIDES[building]?.(parts, world) ?? []
        rides.setDefs(d)
        setDefs(d)
        if (import.meta.env.DEV) console.info(`[edificios walk] world from ${parts.length} parts, ${d.length} rides, in ${Math.round(performance.now() - t0)} ms`)
      })
      .catch((e: Error) => console.warn(`[edificios walk] ${e.message}`))
    return () => void (live = false)
  }, [building, world, rides, gardener])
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

  // Space: in a boarding zone, jump in / call the cabin; anywhere else, jump
  useEffect(() => {
    if (!active) return
    const down = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.target instanceof HTMLInputElement) return
      e.preventDefault()
      if (e.repeat) return
      if (gardener.air?.phase !== 'air' && rides.zone()) rides.press()
      else gardener.wantJump = true
    }
    addEventListener('keydown', down)
    return () => removeEventListener('keydown', down)
  }, [active, rides, gardener])

  // the rides first (they place a carried gardener) …
  useFrame((_, raw) => {
    rides.update(Math.min(raw, 0.1), speed)
    cabins.current.forEach((g, i) => {
      const d = rides.defs[i]
      if (!g || !d) return
      const c = rides.cabinAt(i)
      g.position.set(c[0], c[1], c[2])
      g.rotation.y = Math.atan2(d.uphill[0], d.uphill[1])
      g.visible = intro.mode === 'off'
    })
  }, -1)
  // … the walker's level after the gardener has moved; the prompt; the room camera
  const said = useRef('')
  const room = useRef(false)
  const camera = useThree((st) => st.camera)
  useFrame(() => {
    // (in a jump's flight the level stays the take-off one, until the landing sets it)
    if (!gardener.ride && gardener.air?.phase !== 'air') world.sync(gardener.pos.x, gardener.pos.z)
    const text = active ? rides.prompt : ''
    if (text !== said.current) onPrompt((said.current = text))
    const c = controls.current as Controls | null
    const r = active && !gardener.ride ? world.roomAt(gardener.pos.x, gardener.pos.z, world.level) : undefined
    if (c && !!r !== room.current) {
      room.current = !!r
      c.minDistance = r ? 0.6 : 2.5
      c.maxDistance = r ? 3.4 : 18
      if (r) {
        // up under the eaves, on the room's far side from the gardener, looking down at it
        const p = gardener.pos
        let dx = r.cx - p.x
        let dz = r.cz - p.z
        const l = Math.hypot(dx, dz)
        ;[dx, dz] = l > 0.3 ? [dx / l, dz / l] : [r.ux, r.uz]
        camera.position.set(p.x + dx * 1.8, r.eaves - 0.35, p.z + dz * 1.8)
        c.target.set(p.x, r.base + 1, p.z)
      }
    }
    if (c && r) {
      // (after Follow has moved it) the camera stays inside the room's walls
      const dx = camera.position.x - r.cx
      const dz = camera.position.z - r.cz
      const u = Math.max(-r.hu + 0.35, Math.min(r.hu - 0.35, dx * r.ux + dz * r.uz))
      const v = Math.max(-r.hv + 0.35, Math.min(r.hv - 0.35, -dx * r.uz + dz * r.ux))
      camera.position.set(r.cx + r.ux * u - r.uz * v, Math.max(r.base + 0.8, Math.min(r.eaves - 0.3, camera.position.y)), r.cz + r.uz * u + r.ux * v)
      c.update()
    }
  })

  // dev: window.__walk, to teleport the gardener and read the world
  useEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as { __walk?: unknown }
    w.__walk = {
      gardener,
      world,
      rides,
      teleport: (x: number, z: number, y = 0) => {
        gardener.ride = undefined
        gardener.air = undefined
        gardener.goal = null
        gardener.pos.set(x, y, z)
        world.place(x, y, z)
        gardener.pos.y = world.level
      },
      info: () => ({ pos: gardener.pos.toArray().map((v) => Math.round(v * 100) / 100), level: world.level, riding: rides.riding, hop: !!rides.hop, u: rides.u.slice(), prompt: rides.prompt }),
    }
  }, [gardener, world, rides])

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
