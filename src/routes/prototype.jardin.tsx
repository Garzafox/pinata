// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// Garden builder, round 7. Round 1 settled on pieces over voxels, round 2 on the mosaic ground, round 3 added grass,
// shadows, hills and the perf panel (P), rounds 4–5 settled the flat ground on Flecos or Briznas, round 6 the walls on
// soil (Tierra, the default) or cantera, which the player now paints on with a brush (see git log).
// ?flat=C (Flecos, default) or B (Briznas).
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { z } from 'zod'
import { Garden } from '~/pinata/prototype/jardin/Garden'

export const Route = createFileRoute('/prototype/jardin')({
  validateSearch: z.object({ flat: z.enum(['B', 'C']).catch('C') }),
  head: () => ({ meta: [{ title: 'Jardín — prototype' }] }),
  ssr: false,
  component: Jardin,
})

function Jardin() {
  const { flat } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  return <Garden key={flat} flat={flat} onFlat={(f) => navigate({ search: { flat: f }, replace: true })} />
}
