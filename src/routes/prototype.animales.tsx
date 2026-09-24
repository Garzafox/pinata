// PROTOTYPE — Viva-Piñata-style garden game, step 1: what should the animals look like?
// Round 4: what should piñata paper look like? The same eleven animals with walk cycles, switchable via
// ?variant=A|E|F|G on /prototype/animales. A: rounded cubes (reference) · E/F/G: soft cubes wrapped in paper
// textures — fine fringe, scalloped petals, crinkled crepe — with Viva-Piñata-style eyes.
// (B, C and the geometric-fringe D live in this branch's history.)
// Throwaway route; lives on branch prototype/pinata-animals only.
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { kits } from '~/pinata/prototype/styles'
import { Stage } from '~/pinata/prototype/Stage'
import { Switcher } from '~/pinata/prototype/Switcher'

export const Route = createFileRoute('/prototype/animales')({
  validateSearch: z.object({ variant: z.enum(['A', 'E', 'F', 'G']).catch('E') }),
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
