// PROTOTYPE — Viva-Piñata-style garden game, step 1: what should the animals look like?
// Round 3: two style groups of the same eleven animals, each with walk cycles, switchable via ?variant=A|D
// on /prototype/animales. A: rounded cubes · D: boxy piñatas with crepe-paper fringe on every face.
// (B round piñatas and C alebrijes were dropped after round 2; they live in this branch's history.)
// Throwaway route; lives on branch prototype/pinata-animals only.
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { kits } from '~/pinata/prototype/styles'
import { Stage } from '~/pinata/prototype/Stage'
import { Switcher } from '~/pinata/prototype/Switcher'

export const Route = createFileRoute('/prototype/animales')({
  validateSearch: z.object({ variant: z.enum(['A', 'D']).catch('D') }),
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
