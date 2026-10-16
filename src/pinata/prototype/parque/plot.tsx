// PROTOTYPE — the garden in the park (docs/pinata-logic-and-behaviour.md, decisions 55–57, 69 and 70): the jardín's
// sculptable heightfield and its plot of pieces and crops (../mundo/garden.ts), in the park's ground paper with the
// jardín's water plane. It starts as the preset — a pond dug in it, three cempasúchil in bloom, a tree, a bare nopal
// and a comedero — and, with the game on (?fauna=1), the save's garden is laid over it once loaded. The nopales are
// bare: their tunas hang on them as pickups (`tunasOf`, back each dawn), and the first comedero's maíz is the wild
// piñatas' game's (`comederoOf`). Editing it (B near the plot) is the jardín's editor (../jardin/editor.tsx); the
// pieces' pots and the crops grow on the garden clock the page passes in (game hours).
import { useMemo } from 'react'
import type { ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { Crops } from '../jardin/crops'
import { EditMarks, type PlotEditor, type ToolDef, editTools, usePlotState } from '../jardin/editor'
import { tileCentre } from '../jardin/grid'
import { Pieces, pieceMatrix } from '../jardin/pieces'
import { NOPAL_TUNAS, type PropKey } from '../jardin/props'
import { CELLS, Heightfield, PLOT, WATER } from '../jardin/terrain'
import { GardenPlot, type GardenSave, normalizeGarden } from '../mundo/garden'
import type { Pickup } from '../mundo/pickups'

/** the pieces the park's plot takes (its nopal is bare), and its editing tools */
export const PARK_PIECES: readonly PropKey[] = ['maceta', 'arbol', 'nopalLiso', 'comedero']
export const PARK_TOOLS: ToolDef[] = editTools('nopalLiso')
/** a pot of cempasúchil blooms in a game day (the garden clock is in game hours) */
export const POT_GROW_H = 24
/** how near the plot's edge the gardener must be to edit it or send a card to it (m) */
export const NEAR_PLOT = 5
/** whether the gardener is at the garden (on the plot or within NEAR_PLOT of it) */
export const atGarden = (x: number, z: number) => Math.max(Math.abs(x), Math.abs(z)) < PLOT / 2 + NEAR_PLOT

const PRESET: [PropKey, number, number][] = [
  ['maceta', 1, -5],
  ['maceta', 2, -5],
  ['maceta', 1, -4],
  ['arbol', -6, 4],
  ['nopalLiso', -2, 5],
  ['comedero', -3, 2],
]

export interface ParkPlot {
  field: Heightfield
  plot: GardenPlot
}

/** the park's garden, laid down as the preset (the save, once loaded, goes over it: restoreGarden) */
export function useParkPlot(): ParkPlot {
  return useMemo(() => {
    const field = new Heightfield()
    const plot = new GardenPlot({ dry: (tx, tz) => field.at(tileCentre(tx), tileCentre(tz)) > WATER + 0.08 })
    for (let i = 0; i < 26; i++) field.sculpt('dig', 4, 3, 1.7, 0.05)
    field.flush()
    // already in bloom: planted a day before the game's first hour
    PRESET.forEach(([key, x, z], i) => plot.place(key, x + PLOT / 2, z + PLOT / 2, i, -POT_GROW_H))
    return { field, plot }
  }, [])
}

/** lays a saved garden over the preset; false (the preset stays) if there's none or it can't be used */
export function restoreGarden(pp: ParkPlot, raw: unknown) {
  const save = normalizeGarden(raw, CELLS, PARK_PIECES)
  if (!save || !pp.field.restore(save.h, save.wall)) return false
  pp.plot.load(save)
  return true
}

/** the garden as the save keeps it */
export const gardenSave = (pp: ParkPlot): GardenSave => ({ ...pp.plot.toJSON(), h: pp.field.h, wall: pp.field.wall })

/** the tunas on every bare nopal's pads, in the park's frame (ids by the nopal, so what's taken stays taken) */
export function tunasOf(pp: ParkPlot): Pickup[] {
  const m = new THREE.Matrix4()
  const v = new THREE.Vector3()
  return pp.plot.pieces
    .filter((p) => p.key === 'nopalLiso')
    .flatMap((p) => {
      pieceMatrix(pp.field, p, m)
      return NOPAL_TUNAS.map((c, i) => {
        v.set(...c).applyMatrix4(m)
        return { id: `tuna:${p.id}:${i}`, item: 'tuna' as const, x: v.x, y: v.y - pp.field.at(v.x, v.z), z: v.z }
      })
    })
}

/** the first comedero's middle, where its maíz lies (null: the plot has none) */
export function comederoOf(pp: ParkPlot): { x: number; z: number } | null {
  const feeder = pp.plot.pieces.find((p) => p.key === 'comedero')
  if (!feeder) return null
  const v = new THREE.Vector3().applyMatrix4(pieceMatrix(pp.field, feeder, new THREE.Matrix4()))
  return { x: v.x, z: v.z }
}

/** The plot drawn: its ground (tapped to walk, or edited), the water, the pieces and the crops. */
export function PlotView({
  pp,
  material,
  clock,
  onTap,
  edit,
}: {
  pp: ParkPlot
  material: THREE.Material
  /** the garden clock (game hours), for the pots and crops */
  clock: React.RefObject<number>
  onTap: (p: THREE.Vector3) => void
  /** the editor while editing (null: walking) */
  edit: PlotEditor | null
}) {
  const { pieces, crops } = usePlotState(pp.plot)
  return (
    <group>
      <mesh
        geometry={pp.field.geometry}
        material={material}
        receiveShadow
        userData={{ perf: 'ground' }}
        onPointerMove={edit?.onPointerMove}
        onPointerOut={edit?.onPointerOut}
        onPointerDown={edit?.onPointerDown}
        onClick={(e: ThreeEvent<MouseEvent>) => (edit ? edit.onClick(e) : e.delta <= 4 && onTap(e.point.clone()))}
      />
      <mesh rotation-x={-Math.PI / 2} position={[0, WATER, 0]} raycast={() => null} receiveShadow userData={{ perf: 'water' }}>
        <planeGeometry args={[PLOT, PLOT]} />
        <meshStandardMaterial color="#3aa0d8" transparent opacity={0.82} roughness={0.35} />
      </mesh>
      <Pieces pieces={pieces} field={pp.field} clock={clock} grow={POT_GROW_H} every={1} onPick={(p, e) => (edit ? edit.onPiece(p, e) : e.stopPropagation())} />
      <Crops crops={crops} field={pp.field} clock={clock} />
      {edit && <EditMarks ed={edit} field={pp.field} plot={pp.plot} active />}
    </group>
  )
}
