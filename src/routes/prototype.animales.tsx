// PROTOTYPE — Viva-Piñata-style garden game, step 1: what should the animals look like?
// Round 5: piñata paper as fur. The same eleven animals with walk cycles, switchable via ?variant=A|H|I on
// /prototype/animales. A: rounded cubes (reference) · H: shell fur with wide paper strands · I: hair cards
// (instanced paper strips). Earlier rounds (B, C, D, E–G) live in this branch's history.
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { kits } from '~/pinata/prototype/styles'
import { Stage } from '~/pinata/prototype/Stage'
import { Switcher } from '~/pinata/prototype/Switcher'

export const Route = createFileRoute('/prototype/animales')({
  validateSearch: z.object({ variant: z.enum(['A', 'H', 'I']).catch('H') }),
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
