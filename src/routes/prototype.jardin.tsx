// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// Garden builder, round 5: the ground's pattern, paired by slope. Round 1 settled on pieces over voxels, round 2 on the
// mosaic ground, round 3 added grass, shadows, hills and the perf panel (P), round 4 compared four pointed-oval patterns
// and found B and C best on the flat, A and D on slopes (see git log). So each variant is a flat pattern plus a slope
// pattern, switchable with ?variant= (← / → too); dug ground shows soil in all of them:
//   A  Briznas + Teselas    B  Briznas + Escamas    C  Flecos + Teselas    D  Flecos + Escamas
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { Switcher } from '~/pinata/prototype/jardin/common'
import { Garden } from '~/pinata/prototype/jardin/Garden'

export const Route = createFileRoute('/prototype/jardin')({
  validateSearch: z.object({ variant: z.enum(['A', 'B', 'C', 'D']).catch('A') }),
  head: () => ({ meta: [{ title: 'Jardín — prototype' }] }),
  ssr: false,
  component: Jardin,
})

function Jardin() {
  const { variant } = Route.useSearch()
  return (
    <>
      <Garden key={variant} pattern={variant} />
      <Switcher current={variant} />
    </>
  )
}
