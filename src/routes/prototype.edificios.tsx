// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// The hero buildings of Parque Fundidora, one at a time at real scale, in papercraft styles to choose from
// (?b=horno3&variant=A…, ◀ ▶ or ← / →; 1 2 3 switch the view). The chosen style becomes the building in the park, and the
// pattern for the building skill (see src/pinata/prototype/edificios).
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { Edificios } from '~/pinata/prototype/edificios/Edificios'
import { BUILDINGS, VARIANTS } from '~/pinata/prototype/edificios/types'

export const Route = createFileRoute('/prototype/edificios')({
  validateSearch: z.object({ b: z.enum(BUILDINGS).catch('horno3'), variant: z.enum(VARIANTS).catch('A') }),
  head: () => ({ meta: [{ title: 'Edificios — prototype' }] }),
  ssr: false,
  component: Page,
})

function Page() {
  const { b, variant } = Route.useSearch()
  return <Edificios building={b} variant={variant} />
}
