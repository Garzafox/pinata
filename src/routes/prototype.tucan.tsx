// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El tucán: the keel-billed toucan (the tucán pico canoa of the southern jungles), a piñata garden bird — an original
// design, built with the same technique (an SDF body in tile-mosaic paper, a huge banded bill whose lower mandible drops
// open, hinged wings).
// ?variant=CC (default) | AC | BC — the three kept variants (the user's picks), a shape then the colours it wears:
// shapes A (Pico canoa, the real keel-billed toucan), B (Tucancito, a toy), C (Toco de fiesta), all in colours C (the
// turquoise alebrije with the toco's bill). Also picked in the panel's Variant menu, which swaps the model in place and
// keeps the pick here.
// ?view=side (profile, facing right) · threequarter · front (head-on) · withfox (next to the fox) · low · face (the head close)
// ?paper=relief (default) | tiles | strips; ?flaps=1|0; ?knobs=relief:0.6,… (see withKnobs in paper/stripPaper.ts).
// ?clip=walk (default: two-footed hops) | idle | eat (a fruit picked up and tossed down) | flap (wing flapping) | fence
// (bill fencing) — the animation to start with (also picked in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid, for comparison).
// ?freeze=1 holds a clean standing pose for deterministic screenshots; with ?at=<s> it holds the clip at that time instead.
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import type { VARIANTS } from '~/pinata/prototype/tucan/tucan'
import { TucanStage } from '~/pinata/prototype/tucan/TucanStage'

export const Route = createFileRoute('/prototype/tucan')({
  validateSearch: z.object({
    variant: z.enum(['CC', 'AC', 'BC'] as const satisfies typeof VARIANTS).catch('CC'),
    view: z.enum(['side', 'threequarter', 'front', 'withfox', 'low', 'face']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'eat', 'flap', 'fence']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    at: z.coerce.number().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Tucán — prototype' }] }),
  ssr: false,
  component: Tucan,
})

function Tucan() {
  const { variant, view, freeze, paper, flaps, mesh, knobs, clip, at } = Route.useSearch()
  const navigate = Route.useNavigate()
  // a variant picked in the panel: into the URL (replacing the entry, the other params kept), the page stays mounted
  const onVariant = (v: typeof variant) => void navigate({ search: (prev) => ({ ...prev, variant: v }), replace: true })
  return <TucanStage view={view} variant={variant} onVariant={onVariant} freeze={freeze ?? false} paper={paper} flaps={flaps} mesh={mesh} knobs={knobs} clip={clip} at={at} />
}
