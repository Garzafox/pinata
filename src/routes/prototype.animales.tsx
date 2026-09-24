// PROTOTYPE — Viva-Piñata-style garden game, step 1: what should the animals look like?
// Three style groups of the same five animals (Burro, Zorro, Xolo, Ajolote, Gallo), each with walk cycles,
// switchable via ?variant=A|B|C on /prototype/animales. A: rounded cubes · B: crepe-paper piñatas · C: carved alebrijes.
// Throwaway route; lives on branch prototype/pinata-animals only.
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { kits } from '~/pinata/prototype/styles'
import { Stage } from '~/pinata/prototype/Stage'
import { Switcher } from '~/pinata/prototype/Switcher'

export const Route = createFileRoute('/prototype/animales')({
  validateSearch: z.object({ variant: z.enum(['A', 'B', 'C']).catch('B') }),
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
