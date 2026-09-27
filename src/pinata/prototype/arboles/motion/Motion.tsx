// PROTOTYPE — the trees come alive (/prototype/arboles?variant=A|C|D|F&action=alive|fell|pinata|harvest): the four
// trees in their moving rigs (./tree), the pieces that fall off them (./pieces), and the gardener (./gardener) dressed in
// the Vestidor's outfit, all stepped by one Director (./director) on the panel's clock. Tapping a tree picks it as the
// target (and, felling or breaking, sends the gardener to it; harvesting, to shake it).
import { useEffect, useMemo } from 'react'
import { type ThreeEvent, useFrame } from '@react-three/fiber'
import { Dressed } from '../../vestidor/Dressed'
import type { Outfit } from '../../vestidor/outfit'
import type { Heightfield } from '../../jardin/terrain'
import type { TreeBuilt, TreeKind } from '../types'
import { Director } from './director'
import { Fx } from './pieces'
import { type Action, type Hub, type LiveStyle, chipStyleOf } from './settings'
import { TreeRig } from './tree'

/** the worlds whose effect is mounted (see the disposal in Motion) */
const LIVE = new Set<Director>()

/** steps the world: first in the frame, before Dressed poses the rig from the clip it sets */
function Step({ world }: { world: Director }) {
  useFrame((_, dt) => world.update(dt))
  return null
}
/** after Dressed: the axe, and the poses the clips don't have */
function After({ world }: { world: Director }) {
  useFrame(() => world.g.afterPose())
  return null
}

export function Motion({
  style,
  trees,
  spots,
  field,
  outfit,
  hub,
  action,
}: {
  style: LiveStyle
  trees: { kind: TreeKind; built: TreeBuilt }[]
  spots: Record<TreeKind, [number, number]>
  field: Heightfield
  outfit: Outfit
  hub: Hub
  action: Action
}) {
  const world = useMemo(() => {
    const fx = new Fx((k) => chipStyleOf(style, k))
    const rigs = trees.map((t) => new TreeRig(t.kind, t.built, spots[t.kind], fx.fruitBuilt[t.kind]))
    return new Director(hub, rigs, fx, (x, z) => field.at(x, z), outfit)
    // the outfit is read once (the page loads it once)
  }, [style, trees, spots, field, hub])
  world.action = action
  useEffect(() => {
    hub.cmd = {
      fell: (k) => world.fell(k),
      shake: (k) => world.shake(k),
      collect: () => world.collect(),
      reset: () => world.reset(),
    }
    if (import.meta.env.DEV) (window as unknown as { __arboles: unknown }).__arboles = world
    LIVE.add(world)
    return () => {
      hub.cmd = null
      // Freed only once it's really gone: effects can be torn down and run again on a world that's still drawn (a
      // style switch through the router did, leaving every tree disposed and out of the scene), so wait a tick and
      // free it only if it didn't come back.
      LIVE.delete(world)
      setTimeout(() => {
        if (LIVE.has(world)) return
        for (const t of world.trees) t.dispose()
        world.fx.dispose()
      }, 0)
    }
  }, [world, hub])

  const tap = (kind: TreeKind) => (e: ThreeEvent<MouseEvent>) => {
    // a drag (orbiting) isn't a tap
    if (e.delta > 6) return
    e.stopPropagation()
    world.target(kind)
    if (world.action === 'fell' || world.action === 'pinata') world.fell(kind)
    else if (world.action === 'harvest') world.shake(kind)
  }

  return (
    <>
      <Step world={world} />
      {world.trees.map((t) => (
        <group key={t.kind}>
          <primitive object={t.root} />
          <group position={t.root.position}>
            <primitive object={t.proxy} onClick={tap(t.kind)} />
          </group>
        </group>
      ))}
      <primitive object={world.fx.group} />
      <group ref={(g) => void (world.g.group = g)} userData={{ perf: 'gardener' }}>
        <Dressed outfit={outfit} anim={world.g.anim} />
      </group>
      <After world={world} />
    </>
  )
}
