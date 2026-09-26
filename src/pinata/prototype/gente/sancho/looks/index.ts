// PROTOTYPE — throwaway look test on the prototype/pinata-animals branch: Sancho Panza, redone from scratch to fit Don
// Quijote (the user threw the old one away). Quijote is a carved and painted wooden folk figure (../../quijote/head.ts:
// angular planes, painted wood grain, painted eyes with an outline, a hinged jaw). Options, on
// /prototype/gente?variant=sancho&look=<key> (↑ / ↓ cycle them; view=pair stands them beside Quijote):
//   B · Gemelo   — Quijote's own carving language: angular planes, a short black beard, straw hat, peasant jerkin, alforja
//   C · Redondo  — the same craft cut round: a chunky, jolly roly-poly carving, clean-shaven, double chin, broad felt hat
//   D · Escudero — dressed as Quijote's squire in his palette, a small dented tin cap echoing the basin, a leather jerkin
// Each option is ./<key>.ts (build), ./<key>.paint.ts (materials) and ./<key>.pose.ts (its Motion). Node-safe here.
import type { Figure } from '../../../humano/body'
import { build as buildB } from './b'
import { build as buildC } from './c'
import { build as buildD } from './d'

export type LookKey = 'B' | 'C' | 'D'
export const LOOK_KEYS: LookKey[] = ['B', 'C', 'D']

export const LOOK_NAMES: Record<LookKey, string> = {
  B: 'Gemelo · carved like Quijote',
  C: 'Redondo · carved round',
  D: 'Escudero · the squire in his colours',
}

export const LOOK_BUILDERS: Record<LookKey, () => Figure<string>> = { B: buildB, C: buildC, D: buildD }
