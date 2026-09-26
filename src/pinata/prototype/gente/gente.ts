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
//   mariposa   · a kid dressed as a monarch, paper wings on her back; her head being redone (options: ./mariposa/heads)
//   pirata1    · background pirate 1: a round carved figure, clean-shaven, a felt hat (built as a Sancho option)
//   guardia1   · background medieval guard 1: a carved squire in a punched-tin kettle hat (built as a Sancho option)
// Taller, rounder or smaller figures are the one adult body kit scaled on the stage (Motion.size in ./special.ts).
// Each lives in ./<name>/ (builder, paint, pose). Node-safe: baked on the dev server (see ../paper/bake.ts).
import type { Figure } from '../humano/body'
import { buildAlebrijero } from './alebrijero/alebrijero'
import { buildCalavera } from './calavera/calavera'
import { buildChinelo } from './chinelo/chinelo'
import { buildCurandera } from './curandera/curandera'
import { buildLuchador } from './luchador/luchador'
import { HEAD_KEYS as MARIPOSA_HEAD_KEYS, HEAD_NAMES as MARIPOSA_HEAD_NAMES, type HeadKey as MariposaHeadKey } from './mariposa/heads/index'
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

/** a character's options, when it has them (Mariposa's heads: ./mariposa/heads) */
export type Look = MariposaHeadKey
export type Gente = Figure<GenteVariant> & { look?: Look }

const BUILDERS: Record<GenteVariant, (look?: Look) => Figure<string>> = {
  viejito: buildViejito,
  pinatero: buildPinatero,
  chinelo: buildChinelo,
  curandera: buildCurandera,
  alebrijero: buildAlebrijero,
  calavera: buildCalavera,
  quijote: buildQuijote,
  sancho: buildSancho,
  luchador: buildLuchador,
  mariposa: (look) => buildMariposa(look),
  pirata1: buildPirata1,
  guardia1: buildGuardia1,
}

/** `look`: an option, for a character that has them (see OPTIONS) */
export function buildGente(variant: GenteVariant = 'viejito', look?: Look): Gente {
  return { ...BUILDERS[variant](look), variant, look }
}

/** the characters with options to pick from, their keys and names (the stage's second bar, ?look=, view=options) */
export const OPTIONS: Partial<Record<GenteVariant, { keys: Look[]; names: Record<Look, string> }>> = {
  mariposa: { keys: MARIPOSA_HEAD_KEYS, names: MARIPOSA_HEAD_NAMES },
}
