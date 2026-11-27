// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// La rata: a rat as a creature of the piñata garden — an original design, built with the same technique as the fox
// (/prototype/pretztail) and the ardilla (/prototype/ardilla). It scurries, sniffs and washes its face, sits up to gnaw
// a seed held in both fore paws, and stands up tall to scent the air.
// ?variant=BA (default) | BB | BC | CA | CB | CC — the six kept variants (the user's picks), a body then the colours it
// wears: bodies B (Ratita, the chubby toy rat) and C (Rata canguro, Merriam's kangaroo rat, which hops); colours A
// (agouti brown), B (the lilac-hooded fancy rat), C (fiesta: tangerine, turquoise and fuchsia). Also picked in the
// panel's Variant menu, which swaps the model in place and keeps the pick here.
// ?view=side (profile, facing right) · threequarter (from the front-left, a little above) · front (head-on) · withfox (next to the fox)
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look; ?flaps=1|0 — the silhouette flaps on/off;
// ?knobs=relief:0.6,… — look overrides (see withKnobs in paper/stripPaper.ts).
// ?clip=walk (default: B's scurry, or C's hop) | idle | eat | alza (the stand-up sniff) — the animation to start with
// (also picked in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid, for comparison).
// ?freeze=1 holds a clean standing pose for deterministic screenshots; with ?at=<s> it holds the clip at that time instead.
// ?cam=x,y,z and ?target=x,y,z override the view's camera (any angle, for close-ups).
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import type { RATA_VARIANTS } from '~/pinata/prototype/rata/rata'
import { RataStage } from '~/pinata/prototype/rata/RataStage'

export const Route = createFileRoute('/prototype/rata')({
  validateSearch: z.object({
    variant: z.enum(['BA', 'BB', 'BC', 'CA', 'CB', 'CC'] as const satisfies typeof RATA_VARIANTS).catch('BA'),
    view: z.enum(['side', 'threequarter', 'front', 'withfox']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'eat', 'alza']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    at: z.coerce.number().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Rata — prototype' }] }),
  ssr: false,
  component: Rata,
})

function Rata() {
  const { variant, view, freeze, paper, flaps, mesh, knobs, clip, at, cam, target } = Route.useSearch()
  const navigate = Route.useNavigate()
  // a variant picked in the panel: into the URL (replacing the entry, the other params kept), the page stays mounted
  const onVariant = (v: typeof variant) => void navigate({ search: (prev) => ({ ...prev, variant: v }), replace: true })
  return (
    <RataStage
      variant={variant}
      onVariant={onVariant}
      view={view}
      freeze={freeze ?? false}
      paper={paper}
      flaps={flaps}
      mesh={mesh}
      knobs={knobs}
      clip={clip}
      at={at}
      cam={cam}
      target={target}
    />
  )
}
