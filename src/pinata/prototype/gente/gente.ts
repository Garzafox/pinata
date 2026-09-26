// PROTOTYPE — throwaway look test on the prototype/pinata-animals branch: which humans should live in the piñata
// garden? Six candidates on one route (/prototype/gente), one per ?variant=, each a masked person built on the humans'
// body kit (../humano/body.ts, docs/pinata-humans.md), for the user to pick from:
//   viejito    · Danza de los Viejitos: a pink smiling old man's mask, a ribboned hat, a cane; the garden's elder
//   pinatero   · the piñata maker: a seven-point star piñata worn as the mask, tissue fringe; the garden's host
//   chinelo    · Morelos carnival dancer: an upturned-beard mask under a tall plumed hat, a long velvet robe
//   curandera  · the vet: a burnished black-clay (barro negro) sun mask, a rebozo, a bundle of herbs
//   alebrijero · the builder: a copal-wood alebrije mask painted in Oaxacan dots, an apron, a chisel
//   calavera   · the night visitor: a sugar-skull mask with a cempasúchil crown, a flat printed dress
// Each lives in ./<name>/ (builder, paint, pose). Node-safe: baked on the dev server (see ../paper/bake.ts).
import type { Figure } from '../humano/body'
import { buildAlebrijero } from './alebrijero/alebrijero'
import { buildCalavera } from './calavera/calavera'
import { buildChinelo } from './chinelo/chinelo'
import { buildCurandera } from './curandera/curandera'
import { buildPinatero } from './pinatero/pinatero'
import { buildViejito } from './viejito/viejito'

export type GenteVariant = 'viejito' | 'pinatero' | 'chinelo' | 'curandera' | 'alebrijero' | 'calavera'

export const VARIANTS: { key: GenteVariant; name: string }[] = [
  { key: 'viejito', name: 'Viejito · the elder' },
  { key: 'pinatero', name: 'Piñatero · the host' },
  { key: 'chinelo', name: 'Chinelo · the dancer' },
  { key: 'curandera', name: 'Curandera · the vet' },
  { key: 'alebrijero', name: 'Alebrijero · the builder' },
  { key: 'calavera', name: 'Calavera · the night visitor' },
]

export type Gente = Figure<GenteVariant>

const BUILDERS: Record<GenteVariant, () => Figure<string>> = {
  viejito: buildViejito,
  pinatero: buildPinatero,
  chinelo: buildChinelo,
  curandera: buildCurandera,
  alebrijero: buildAlebrijero,
  calavera: buildCalavera,
}

export function buildGente(variant: GenteVariant = 'viejito'): Gente {
  return { ...BUILDERS[variant](), variant }
}
