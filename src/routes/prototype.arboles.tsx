// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// The garden trees: Parque Fundidora's four trees (sabino, encino, anacahuita, palo verde) in ten papercraft styles to
// choose from (?variant=A…J, ◀ ▶ or ← / →). The chosen style becomes the garden's trees, and the park's, simplified for
// distance (see src/pinata/prototype/arboles).
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { Arboles } from '~/pinata/prototype/arboles/Arboles'
import { VARIANTS } from '~/pinata/prototype/arboles/types'

export const Route = createFileRoute('/prototype/arboles')({
  validateSearch: z.object({ variant: z.enum(VARIANTS).catch('A') }),
  head: () => ({ meta: [{ title: 'Árboles — prototype' }] }),
  ssr: false,
  component: Page,
})

function Page() {
  const { variant } = Route.useSearch()
  return <Arboles variant={variant} />
}
