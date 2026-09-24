// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// Pretztail (the piñata fox) rebuilt procedurally from three reference images, one route per camera:
// ?view=side (running, side-on) · threequarter (standing, 3/4 from the front-right) · fringe (flying, paper strips).
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { PretztailStage } from '~/pinata/prototype/pretztail/PretztailStage'

export const Route = createFileRoute('/prototype/pretztail')({
  validateSearch: z.object({ view: z.enum(['side', 'threequarter', 'fringe']).catch('threequarter') }),
  head: () => ({ meta: [{ title: 'Pretztail — prototype' }] }),
  ssr: false,
  component: Pretztail,
})

function Pretztail() {
  const { view } = Route.useSearch()
  return <PretztailStage view={view} />
}
