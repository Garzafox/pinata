// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// Garden builder, round 6: how raised ground is treated. Round 1 settled on pieces over voxels, round 2 on the mosaic
// ground, round 3 added grass, shadows, hills and the perf panel (P), rounds 4–5 settled the flat ground on Flecos or
// Briznas (see git log). Four treatments for raised ground, switchable with ?variant= (← / → too), each over
// ?flat=C (Flecos) or B (Briznas):
//   A  Tierra     Minecraft: soil walls, a grass fringe      B  Terrazas  Animal Crossing / a cardboard contour model
//   C  Cantera    BotW cliffs: a cantera stone mosaic        D  Altura    by height: golden zacate, then stone
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { z } from 'zod'
import { Switcher } from '~/pinata/prototype/jardin/common'
import { Garden } from '~/pinata/prototype/jardin/Garden'

export const Route = createFileRoute('/prototype/jardin')({
  validateSearch: z.object({ variant: z.enum(['A', 'B', 'C', 'D']).catch('A'), flat: z.enum(['B', 'C']).catch('C') }),
  head: () => ({ meta: [{ title: 'Jardín — prototype' }] }),
  ssr: false,
  component: Jardin,
})

function Jardin() {
  const { variant, flat } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  return (
    <>
      <Garden key={`${variant}-${flat}`} elev={variant} flat={flat} onFlat={(f) => navigate({ search: (prev) => ({ ...prev, flat: f }), replace: true })} />
      <Switcher current={variant} />
    </>
  )
}
