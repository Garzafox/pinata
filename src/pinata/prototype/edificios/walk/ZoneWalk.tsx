// PROTOTYPE — a landmark zone's physics (../zone.ts), loaded by the page only once the gardener first comes near (this
// module brings Rapier): the stage's walk layer (./Walk.tsx) in the landmark's own frame, drawn where the landmark
// stands, with the park's ground round it; the physics steps only while the gardener is near. The cabins light up with
// the landmark at night (its rig, when the page has it).
import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { Physics } from '@react-three/rapier'
import type * as THREE from 'three'
import type { Legs } from '../../mundo/stamina'
import type { Outfit } from '../../vestidor/outfit'
import { Intro } from '../fx/intro'
import { type FxRig, patchFx } from '../fx/patch'
import type { LandmarkZone } from '../zone'
import { cabinMaterials } from './cabin'
import { WalkLayer } from './Walk'

export default function ZoneWalk({
  zone,
  outfit,
  controls,
  rig,
  speed = 1,
  legs,
  onPrompt,
  spaceTaken,
}: {
  zone: LandmarkZone
  outfit: Outfit
  controls: React.RefObject<unknown>
  rig: FxRig | null
  /** the gardener's pace (the page's slider) */
  speed?: number
  /** the page's pace and sprint, shared with the gardener on open ground */
  legs?: Legs
  onPrompt: (text: string) => void
  /** whether the page uses Space for its own action now */
  spaceTaken?: () => boolean
}) {
  const [inside, setInside] = useState(zone.inside)
  const [near, setNear] = useState(zone.near)
  useEffect(() => zone.on(() => setInside(zone.inside)), [zone])
  // (the physics steps only near: polled, it changes rarely)
  useEffect(() => {
    const t = setInterval(() => setNear(zone.near), 250)
    return () => clearInterval(t)
  }, [zone])
  const materials = useMemo(cabinMaterials, [])
  useLayoutEffect(() => {
    if (rig) for (const m of Object.values(materials)) patchFx(m, rig)
  }, [rig, materials])
  useEffect(() => () => Object.values(materials).forEach((m: THREE.Material) => m.dispose()), [materials])
  const intro = useMemo(() => new Intro(), [])
  const [still, setStill] = useState(false)
  const onReady = useCallback(
    (r: boolean) => {
      zone.setReady(r)
      setStill(r && zone.rides.defs.length === 0)
    },
    [zone],
  )
  useEffect(() => () => zone.dispose(), [zone])
  // the interiors first (../interior: the walker's colliders take them in)
  const [interiors, setInteriors] = useState(false)
  useEffect(() => {
    let live = true
    zone
      .loadInteriors()
      .catch((e: Error) => console.warn(`[zone] ${zone.id}: the interiors failed to load: ${e.message}`))
      .finally(() => live && setInteriors(true))
    return () => void (live = false)
  }, [zone])
  if (!interiors) return null
  return (
    <Suspense fallback={null}>
      <Physics timeStep="vary" gravity={[0, 0, 0]} colliders={false} paused={!inside && (!near || still)}>
        <group position={zone.origin}>
          <WalkLayer
            building={zone.key}
            gardener={zone.local}
            walker={zone.walker}
            rides={zone.rides}
            active={inside}
            speed={speed}
            legs={legs}
            intro={intro}
            materials={materials}
            controls={controls}
            outfit={outfit}
            onPrompt={onPrompt}
            onReady={onReady}
            colliders={zone.colliders}
            origin={zone.origin}
            isActive={zone.isInside}
            near={near}
            spaceTaken={spaceTaken}
          />
        </group>
      </Physics>
    </Suspense>
  )
}
