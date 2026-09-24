// PROTOTYPE — Viva-Piñata-style garden game, step 1: what should the animals look like?
// Round 2: four style groups of the same eleven animals, each with walk cycles, switchable via ?variant=A|B|C|D
// on /prototype/animales. A: rounded cubes (round-1 favorite) · B: crepe-paper piñatas · C: carved alebrijes ·
// D: boxy piñatas (A's shapes with B's paper).
// Throwaway route; lives on branch prototype/pinata-animals only.
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { kits } from '~/pinata/prototype/styles'
import { Stage } from '~/pinata/prototype/Stage'
import { Switcher } from '~/pinata/prototype/Switcher'

export const Route = createFileRoute('/prototype/animales')({
  validateSearch: z.object({ variant: z.enum(['A', 'B', 'C', 'D']).catch('A') }),
  head: () => ({ meta: [{ title: 'Animales — prototype' }] }),
  ssr: false,
  component: Animales,
})

function Animales() {
  const { variant } = Route.useSearch()
  const kit = kits.find((k) => k.key === variant)!
  return (
    <>
      <Stage key={kit.key} kit={kit} />
      <Switcher kits={kits} current={kit.key} />
    </>
  )
}
