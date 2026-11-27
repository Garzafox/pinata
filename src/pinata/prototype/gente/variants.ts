// PROTOTYPE — throwaway look test (see ./gente.ts): the candidates' keys and names alone, apart from their builders, so
// the other human pages can list them (the Variant picker, ../humano/humans.ts) without loading every builder.
export type GenteVariant = 'viejito' | 'pinatero' | 'chinelo' | 'curandera' | 'alebrijero' | 'calavera' | 'quijote' | 'sancho' | 'luchador' | 'mariposa' | 'pirata1' | 'guardia1' | 'leafos' | 'leafosF3' | 'fridaA' | 'fridaB' | 'fridaC'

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
  { key: 'leafos', name: 'Leafos · Viva Piñata (the game’s model)' },
  { key: 'leafosF3', name: 'Leafos F3 · rebuilt (heart face, anime eyes, lock hair)' },
  { key: 'fridaA', name: 'Frida A · Tehuana roja' },
  { key: 'fridaB', name: 'Frida B · Casa Azul' },
  { key: 'fridaC', name: 'Frida C · Istmo' },
]
