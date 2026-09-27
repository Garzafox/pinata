// PROTOTYPE tooling — how tall the park's buildings are. OpenStreetMap has almost no heights here, so: the research's
// figures and good guesses by OSM id, then the tags, then a rule by footprint (docs/reference/places/fundidora/README.md §2).
import type { HeroKey } from '../../src/pinata/prototype/parque/data/types'

export const HEIGHTS: Record<number, number> = {
  532336753: 70, // Horno 3: about 70 m (research §2.1)
  345533998: 18, // Nave Lewis, a rolling-mill shed (a guess)
  175305228: 26, // Auditorio Citibanamex (a guess)
  345533997: 10, // Centro de las Artes I
  345533996: 10, // Centro de las Artes II
  431291259: 9, // Casa Rosa, two storeys
  431291257: 9, // Archivo Histórico
  431291264: 14, // Auditorio Carlos Prieto, an industrial shed
  695977672: 8, // Escuela Adolfo Prieto, two levels
  339254027: 12, // Salón de la Fama
  115482417: 28, // Holiday Inn, eight storeys
  476715983: 32, // Arena Monterrey (a guess)
  30987005: 18, // Cintermex (a guess)
}

/** the landmarks that get their own papercraft models in the look rounds */
export const HEROES: Record<number, HeroKey> = { 532336753: 'horno3', 345533998: 'naveLewis', 476715983: 'arena' }

/** OSM maps 6 chimneys, without heights; the official map has a 7th, the Babcock & Wilcox boilers' (research §2.1) */
export const CHIMNEY_HEIGHT = 45
export const EXTRA_CHIMNEYS: { e: number; n: number; name: string }[] = [{ e: 250, n: 30, name: 'Calderas Babcock & Wilcox' }]

/** everything else: its tags, then a low paper city outside the fence, then by footprint inside it */
export function heightOf(tags: Record<string, string>, area: number, city: boolean, seed: number): number {
  if (tags.height) return parseFloat(tags.height)
  if (tags['building:levels']) return parseFloat(tags['building:levels']) * 3.5
  if (tags.building === 'roof') return 4
  if (city) return 6 + (seed % 7) * 1.5
  return area < 300 ? 4 : area < 2000 ? 8 : 12
}
