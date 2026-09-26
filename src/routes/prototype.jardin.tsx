// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// Garden builder, round 2 (round 1, how Minecraft-y building should be, settled on pieces over voxels: see git log).
// The same garden on every variant: soft clay-like sculpting, four papercraft pieces and the first attract loop (a
// monarca that visits, asks for 3 cempasúchil in bloom, a pond and a tree, and moves in). Only the ground differs:
//   A  Mosaico   the piñatas' own tile-mosaic paper
//   B  Crepé     a lawn of standing crepe cards that part around walkers
//   C  Pintado   soft painted ground with paper grass tufts
// ?variant= switches (← / → too).
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { Switcher } from '~/pinata/prototype/jardin/common'
import { Garden } from '~/pinata/prototype/jardin/Garden'
import { GROUNDS } from '~/pinata/prototype/jardin/grounds'

export const Route = createFileRoute('/prototype/jardin')({
  validateSearch: z.object({ variant: z.enum(['A', 'B', 'C']).catch('A') }),
  head: () => ({ meta: [{ title: 'Jardín — prototype' }] }),
  ssr: false,
  component: Jardin,
})

function Jardin() {
  const { variant } = Route.useSearch()
  const style = GROUNDS.find((g) => g.key === variant)!
  return (
    <>
      <Garden key={variant} style={style} />
      <Switcher current={variant} />
    </>
  )
}
