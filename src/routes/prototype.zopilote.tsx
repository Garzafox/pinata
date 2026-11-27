// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El zopilote: the black vulture that circles over Monterrey and perches on the Fundidora chimneys, as a piñata garden
// bird — an original design, built with the same technique as the gallina (an SDF body in tile-mosaic paper, a bill
// that opens as a V, hinged wings).
// ?variant=CB (default) | AB — the two kept variants (the user's picks from round 1's mix grid), both in the toy's
// slate-lavender with a pink-grey head and pastel bands, also picked in the animation panel's Variant menu, which swaps
// the model in place and keeps the pick here: CB 'Zopilote rey' (the black vulture's build with the king vulture's
// caruncle and wattles and a big ruff) · AB 'Zopilote negro' (the plain black vulture's build).
// ?view=side (profile, facing right) · threequarter · front (head-on) · withfox (next to the fox) · low
// ?paper=relief (default) | tiles | strips; ?flaps=1|0; ?knobs=relief:0.6,… (see withKnobs in paper/stripPaper.ts).
// ?clip=walk (default: a hopping waddle) | idle | eat (tearing a paper scrap) | flap | sun (the wings spread to the sun)
// — the animation to start with (also picked in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid, for comparison).
// ?freeze=1 holds a clean standing pose for deterministic screenshots; with ?at=<s> it holds the clip at that time instead.
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { z } from 'zod'
import { ZopiloteStage } from '~/pinata/prototype/zopilote/ZopiloteStage'

export const Route = createFileRoute('/prototype/zopilote')({
  validateSearch: z.object({
    variant: z.enum(['CB', 'AB']).catch('CB'),
    view: z.enum(['side', 'threequarter', 'front', 'withfox', 'low']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'eat', 'flap', 'sun']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    at: z.coerce.number().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Zopilote — prototype' }] }),
  ssr: false,
  component: Zopilote,
})

function Zopilote() {
  const { variant, view, freeze, paper, flaps, mesh, knobs, clip, at } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  // a variant picked in the panel: into the URL (replacing the entry, the other params kept), the page stays mounted
  const onVariant = (v: typeof variant) => void navigate({ search: (prev) => ({ ...prev, variant: v }), replace: true })
  return <ZopiloteStage view={view} variant={variant} onVariant={onVariant} freeze={freeze ?? false} paper={paper} flaps={flaps} mesh={mesh} knobs={knobs} clip={clip} at={at} />
}
