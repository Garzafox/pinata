// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// La gallina: the domestic hen, the gallo's partner in the piñata garden (/prototype/gallo) — an original design, built
// with the same technique (an SDF body in tile-mosaic paper, a beak that opens as a V, hinged wings).
// ?variant=CA (default) | CB — the two kept variants (the user's picks: round 1's C shape — the backyard hen heavier
// and lower, a fuller upright tail, a four-point comb — in A's colours and in B's), also picked in the animation panel's
// Variant menu, which swaps the model in place and keeps the pick here: CA 'Criolla' (chestnut-rust, a gold-laced
// cape, a cream breast, a near-black tail tipped marigold, yellow legs) · CB 'Juguete' (cream-buff, a marigold and
// orange cape, turquoise and fuchsia wing and tail bands, on a pale blue page).
// ?view=side (profile, facing right) · threequarter · front (head-on) · withfox (next to the fox) · low
// ?paper=relief (default) | tiles | strips; ?flaps=1|0; ?knobs=relief:0.6,… (see withKnobs in paper/stripPaper.ts).
// ?clip=walk (default: the head-bob walk) | idle | eat (pecking grain) | flap (wing flapping) | scratch (scratching the
// ground) — the animation to start with (also picked in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid, for comparison).
// ?freeze=1 holds a clean standing pose for deterministic screenshots; with ?at=<s> it holds the clip at that time instead.
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { z } from 'zod'
import { GallinaStage } from '~/pinata/prototype/gallina/GallinaStage'

export const Route = createFileRoute('/prototype/gallina')({
  validateSearch: z.object({
    variant: z.enum(['CA', 'CB']).catch('CA'),
    view: z.enum(['side', 'threequarter', 'front', 'withfox', 'low']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'eat', 'flap', 'scratch']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    at: z.coerce.number().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Gallina — prototype' }] }),
  ssr: false,
  component: Gallina,
})

function Gallina() {
  const { variant, view, freeze, paper, flaps, mesh, knobs, clip, at } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  // a variant picked in the panel: into the URL (replacing the entry, the other params kept), the page stays mounted
  const onVariant = (v: typeof variant) => void navigate({ search: (prev) => ({ ...prev, variant: v }), replace: true })
  return <GallinaStage view={view} variant={variant} onVariant={onVariant} freeze={freeze ?? false} paper={paper} flaps={flaps} mesh={mesh} knobs={knobs} clip={clip} at={at} />
}
