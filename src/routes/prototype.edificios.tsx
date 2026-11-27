// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// The hero buildings of Parque Fundidora, one at a time at real scale, in papercraft styles to choose from
// (?b=horno3&variant=A…, ◀ ▶ or ← / →; 1 2 3 switch the view). The chosen style becomes the building in the park, and the
// pattern for the building skill (see src/pinata/prototype/edificios).
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { Edificios } from '~/pinata/prototype/edificios/Edificios'
import { BUILDINGS, INTROS, LOOKS, VARIANTS } from '~/pinata/prototype/edificios/types'

export const Route = createFileRoute('/prototype/edificios')({
  validateSearch: z.object({
    b: z.enum(BUILDINGS).catch('horno3'),
    variant: z.enum(VARIANTS).catch('L'),
    // the time of day (hours), the night look and the intro, for deterministic screenshots
    t: z.number().min(0).max(24).optional().catch(undefined),
    look: z.enum(LOOKS).optional().catch(undefined),
    intro: z.enum(INTROS).optional().catch(undefined),
    // walk mode's pace (0.5× … 8×)
    speed: z.number().min(0.5).max(8).optional().catch(undefined),
    // inside the building: its interior (?inside=1)
    inside: z.number().optional().catch(undefined),
    // inside, the shell ghosted round it (?shell=1)
    shell: z.number().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Edificios — prototype' }] }),
  ssr: false,
  // the gardener's parts start loading now, while the page builds its world (see preloadOutfit); imported here, not at
  // the top, so the route tree (every page's) doesn't load the vestidor and three with it
  loader: () => void import('~/pinata/prototype/vestidor/fetchAhead').then((m) => m.preloadOutfit()),
  component: Page,
})

function Page() {
  const { b, variant, t, look, intro, speed, inside, shell } = Route.useSearch()
  return <Edificios building={b} variant={variant} time={t} look={look} intro={intro} speed={speed} inside={!!inside} shell={!!shell} />
}
