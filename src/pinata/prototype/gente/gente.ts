// PROTOTYPE — throwaway look test on the prototype/pinata-animals branch: which humans should live in the piñata
// garden? Candidates on one route (/prototype/gente), one per ?variant=, each a masked person built on the humans'
// body kit (../humano/body.ts, docs/pinata-humans.md), for the user to pick from:
//   viejito    · Danza de los Viejitos: a pink smiling old man's mask, a ribboned hat, a cane; the garden's elder
//   pinatero   · the piñata maker: a seven-point star piñata worn as the mask, tissue fringe; the garden's host
//   chinelo    · Morelos carnival dancer: an upturned-beard mask under a tall plumed hat, a long velvet robe
//   curandera  · the vet: a burnished black-clay (barro negro) sun mask, a rebozo, a bundle of herbs
//   alebrijero · the builder: a copal-wood alebrije mask painted in Oaxacan dots, an apron, a chisel
//   calavera   · the night visitor: a sugar-skull mask with a cempasúchil crown, a flat printed dress
//   quijote    · Don Quijote: a carved wooden face with a talking jaw under Mambrino's tin basin, punched-tin armour, a lance; tall, thin
//   sancho     · Sancho Panza: carved by Quijote's carver, short and round, straw hat, a jaw that chews
//   luchador   · a kid: a papier-mâché luchador helmet-mask, a cape, boots
//   mariposa   · a kid dressed as a monarch: a carved monarch alebrije helmet-mask, paper wings on her back
//   pirata1    · background pirate 1: a round carved figure, clean-shaven, a felt hat (built as a Sancho option)
//   guardia1   · background medieval guard 1: a carved squire in a punched-tin kettle hat (built as a Sancho option)
// Taller, rounder or smaller figures are the one adult body kit scaled on the stage (Motion.size in ./special.ts).
// Each lives in ./<name>/ (builder, paint, pose). Node-safe: baked on the dev server (see ../paper/bake.ts).
import * as THREE from 'three'
import type { Figure, Piece } from '../humano/body'
import { buildAlebrijero } from './alebrijero/alebrijero'
import { buildCalavera } from './calavera/calavera'
import { buildChinelo } from './chinelo/chinelo'
import { buildCurandera } from './curandera/curandera'
import { buildLuchador } from './luchador/luchador'
import { buildMariposa } from './mariposa/mariposa'
import { buildPinatero } from './pinatero/pinatero'
import { buildQuijote } from './quijote/quijote'
import { buildGuardia1 } from './guardia1/guardia1'
import { buildPirata1 } from './pirata1/pirata1'
import { buildSancho } from './sancho/sancho'
import { buildViejito } from './viejito/viejito'

export type GenteVariant = 'viejito' | 'pinatero' | 'chinelo' | 'curandera' | 'alebrijero' | 'calavera' | 'quijote' | 'sancho' | 'luchador' | 'mariposa' | 'pirata1' | 'guardia1'

export const VARIANTS: { key: GenteVariant; name: string }[] = [
  { key: 'viejito', name: 'Viejito · the elder' },
  { key: 'pinatero', name: 'Piñatero · the host' },
  { key: 'chinelo', name: 'Chinelo · the dancer' },
  { key: 'curandera', name: 'Curandera · the vet' },
  { key: 'alebrijero', name: 'Alebrijero · the builder' },
  { key: 'calavera', name: 'Calavera · the night visitor' },
  { key: 'quijote', name: 'Don Quijote · the knight' },
  { key: 'sancho', name: 'Sancho Panza · the squire' },
  { key: 'luchador', name: 'Luchadorcito · a kid' },
  { key: 'mariposa', name: 'Mariposa · a kid' },
  { key: 'pirata1', name: 'Background pirate 1' },
  { key: 'guardia1', name: 'Background medieval guard 1' },
]

export type Gente = Figure<GenteVariant>

const BUILDERS: Record<GenteVariant, () => Figure<string>> = {
  viejito: buildViejito,
  pinatero: buildPinatero,
  chinelo: buildChinelo,
  curandera: buildCurandera,
  alebrijero: buildAlebrijero,
  calavera: buildCalavera,
  quijote: buildQuijote,
  sancho: buildSancho,
  luchador: buildLuchador,
  mariposa: buildMariposa,
  pirata1: buildPirata1,
  guardia1: buildGuardia1,
}

export function buildGente(variant: GenteVariant = 'viejito'): Gente {
  const f = BUILDERS[variant]()
  return { ...f, pieces: mergedByKey(f.pieces), variant }
}

/**
 * One piece per material: the stage draws each piece as its own mesh, so the pieces sharing a key (both arms' skin,
 * the two eyes, a hat's parts) are merged into one geometry: the same pixels in 40% fewer draw calls. Every piece is
 * skinned to the same skeleton, so their skin attributes merge as they are; an attribute only some of them carry
 * (uv, which no gente material reads) is dropped.
 */
export function mergedByKey(pieces: Piece[]): Piece[] {
  const byKey = new Map<string, THREE.BufferGeometry[]>()
  for (const p of pieces) byKey.set(p.key, [...(byKey.get(p.key) ?? []), p.geo])
  return [...byKey].map(([key, geos]) => ({ key, geo: geos.length === 1 ? geos[0]! : mergeSkinned(geos) }))
}

function mergeSkinned(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const names = Object.keys(geos[0]!.attributes).filter((n) => geos.every((g) => g.attributes[n]))
  const out = new THREE.BufferGeometry()
  for (const n of names) {
    const first = geos[0]!.attributes[n] as THREE.BufferAttribute
    const Arr = first.array.constructor as new (len: number) => THREE.TypedArray
    const arr = new Arr(geos.reduce((s, g) => s + (g.attributes[n] as THREE.BufferAttribute).array.length, 0))
    let at = 0
    for (const g of geos) {
      const a = (g.attributes[n] as THREE.BufferAttribute).array
      arr.set(a, at)
      at += a.length
    }
    out.setAttribute(n, new THREE.BufferAttribute(arr, first.itemSize, first.normalized))
  }
  const idx: number[] = []
  let base = 0
  for (const g of geos) {
    const count = (g.attributes.position as THREE.BufferAttribute).count
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(base + g.index.getX(i))
    else for (let i = 0; i < count; i++) idx.push(base + i)
    base += count
  }
  out.setIndex(base > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1))
  for (const g of geos) g.dispose()
  return out
}
