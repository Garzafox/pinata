// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El caballo: a spirited young horse, the classic Mexican horse piñata as a creature of the piñata garden — an
// original design, built with the same technique as the fox (/prototype/pretztail), the colibrí and the burro. Walking on the spot.
// ?view=side (profile of its right side, where the mane falls; facing left) · threequarter (from the front-right, a little above) · front (head-on) · rear (from behind-left: the hindquarters) · behind (straight from behind) · under (low, the groin between the hind legs) · graze (low, close on the grazing muzzle: the eat clip's open mouth) · mouth (closer still, from its right side) · withfox (next to the fox)
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look; ?flaps=1|0 — the silhouette flaps and paper cards on/off;
// ?knobs=relief:0.6,… — look overrides (see withKnobs in paper/stripPaper.ts).
// ?clip=walk (default) | canter | idle | eat — the animation to start with (also picked in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid, for comparison); ?wire=1 shows the triangles.
// ?freeze=1 holds a clean standing pose for deterministic screenshots; with ?at=<s> it holds the clip at that time instead.
// ?rider=1 puts a plain boxy person on its back, riding along: a scale reference for the body's proportions.
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { CaballoStage } from '~/pinata/prototype/caballo/CaballoStage'

export const Route = createFileRoute('/prototype/caballo')({
  validateSearch: z.object({
    view: z.enum(['side', 'threequarter', 'front', 'rear', 'behind', 'under', 'graze', 'mouth', 'withfox']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'canter', 'idle', 'eat']).optional().catch(undefined),
    at: z.coerce.number().optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    wire: z.coerce.boolean().optional().catch(undefined),
    rider: z.coerce.boolean().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Caballo — prototype' }] }),
  ssr: false,
  component: Caballo,
})

function Caballo() {
  const { view, freeze, at, paper, flaps, mesh, wire, knobs, clip, rider } = Route.useSearch()
  return <CaballoStage view={view} freeze={freeze ?? false} at={at} paper={paper} flaps={flaps} mesh={mesh} wire={wire ?? false} knobs={knobs} clip={clip} rider={rider ?? false} />
}
