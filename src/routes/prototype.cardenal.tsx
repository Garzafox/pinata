// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El cardenal: the northern cardinal of Monterrey's backyards (Cardinalis cardinalis) as a piñata garden bird — an
// original design, built with the same technique as the paloma and the gallo (an SDF body in tile-mosaic paper, a
// crest on its own bone, a bill that opens as a V, hinged wings that open and beat).
// ?variant=AD (default) | CD — the two kept pairings (the user's picks), a shape then the colours it wears: shape A
// 'Real' (the photos' proportions) or C 'Fiesta' (sleeker and taller-crested, a long forked fan of tail feathers), both
// in D, the hembra's colours (the female: buff-tan, red-tinged crest, wings and tail, a grey mask). Also picked in the
// panel's Variant menu, which swaps the model in place and keeps the pick here.
// ?view=side (profile, facing right) · threequarter · front (head-on) · withfox (next to the fox) · low
// ?paper=relief (default) | tiles | strips; ?flaps=1|0; ?knobs=relief:0.6,… (see withKnobs in paper/stripPaper.ts).
// ?clip=walk (default: two-footed hops) | idle (crest, head flicks, tail flicks) | eat (cracks a paper seed) | flap
// (wing flapping) | sing (crest up, a song phrase) — the animation to start with (also picked in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid, for comparison).
// ?cam=x,y,z&target=x,y,z override the view's camera (close-ups from any angle).
// ?freeze=1 holds a clean standing pose for deterministic screenshots; with ?at=<s> it holds the clip at that time instead.
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { z } from 'zod'
import type { VARIANTS } from '~/pinata/prototype/cardenal/cardenal'
import { CardenalStage } from '~/pinata/prototype/cardenal/CardenalStage'

export const Route = createFileRoute('/prototype/cardenal')({
  validateSearch: z.object({
    variant: z.enum(['AD', 'CD'] as const satisfies typeof VARIANTS).catch('AD'),
    view: z.enum(['side', 'threequarter', 'front', 'withfox', 'low']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'eat', 'flap', 'sing']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    at: z.coerce.number().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Cardenal — prototype' }] }),
  ssr: false,
  component: Cardenal,
})

function Cardenal() {
  const { variant, view, freeze, paper, flaps, mesh, knobs, clip, at, cam, target } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  // a variant picked in the panel: into the URL (replacing the entry, the other params kept), the page stays mounted
  const onVariant = (v: typeof variant) => void navigate({ search: (prev) => ({ ...prev, variant: v }), replace: true })
  return (
    <CardenalStage
      view={view}
      variant={variant}
      onVariant={onVariant}
      freeze={freeze ?? false}
      paper={paper}
      flaps={flaps}
      mesh={mesh}
      knobs={knobs}
      clip={clip}
      at={at}
      cam={v3(cam)}
      target={v3(target)}
    />
  )
}

/** "x,y,z" (or "x_y_z", for the shoot script's comma-separated params) → a point (or undefined) */
function v3(s: string | undefined): [number, number, number] | undefined {
  const n = s?.split(/[,_]/).map(Number)
  return n && n.length === 3 && n.every(Number.isFinite) ? [n[0]!, n[1]!, n[2]!] : undefined
}
