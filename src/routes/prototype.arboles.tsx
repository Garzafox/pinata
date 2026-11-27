// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// The garden trees: Parque Fundidora's four trees (sabino, encino, anacahuita, palo verde) in ten papercraft styles to
// choose from (?variant=A…J, ◀ ▶ or ← / →). The chosen style becomes the garden's trees, and the park's, simplified for
// distance (see src/pinata/prototype/arboles). ?action=alive|fell|pinata|harvest: how A, C, D and F behave. ?time=22 the stage at that hour (Cielo's sky) · ?lights=C|B the night string-light looks (C, the warm glowing crowns; B, the multicolour lanterns) · ?night=storybook
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { Arboles } from '~/pinata/prototype/arboles/Arboles'
import { ACTIONS } from '~/pinata/prototype/arboles/motion/settings'
import { VARIANTS } from '~/pinata/prototype/arboles/types'

export const Route = createFileRoute('/prototype/arboles')({
  // ?pieces=1: the animation pieces (fruit, leaf chips, logs, stumps, confetti) laid out instead of the trees
  validateSearch: z.object({
    variant: z.enum(VARIANTS).catch('A'), action: z.enum(ACTIONS).catch('alive'), pieces: z.union([z.boolean(), z.number(), z.string()]).optional().transform((v) => v === true || v === 1 || v === '1' || v === 'true').catch(false),
    time: z.coerce.number().min(0).max(24).optional().catch(undefined),
    lights: z.enum(['C', 'B']).optional().catch(undefined),
    night: z.enum(['photo', 'storybook']).optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Árboles — prototype' }] }),
  ssr: false,
  // the gardener's parts start loading now, while the page builds its world (see preloadOutfit); imported here, not at
  // the top, so the route tree (every page's) doesn't load the vestidor and three with it
  loader: () => void import('~/pinata/prototype/vestidor/fetchAhead').then((m) => m.preloadOutfit()),
  component: Page,
})

function Page() {
  const { variant, pieces, action, time, lights, night } = Route.useSearch()
  return <Arboles variant={variant} pieces={pieces} action={action} time={time} lights={lights} night={night} />
}
