// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// La tortuga: a Bolsón tortoise (Mexico's big desert tortoise) as a creature of the piñata garden — an original design,
// built with the same technique as the fox (/prototype/pretztail), the colibrí and the burro. Walking on the spot.
// ?view=side (profile, facing right) · threequarter (from the front-right, a little above) · front (head-on) · top (from
// above: the scutes) · withfox (next to the fox)
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look; ?flaps=1|0 — the silhouette flaps on/off;
// ?knobs=relief:0.6,… — look overrides (see withKnobs in paper/stripPaper.ts).
// ?clip=walk (default) | idle | eat | hide — the animation to start with (also picked in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid, for comparison); ?wire=1 shows the triangles.
// ?freeze=1 holds a clean standing pose for deterministic screenshots; with ?at=<s> it holds the clip at that time instead.
// ?panel=0 hides the animation panel (for walk strips of the live animation).
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { TortugaStage } from '~/pinata/prototype/tortuga/TortugaStage'

export const Route = createFileRoute('/prototype/tortuga')({
  validateSearch: z.object({
    view: z.enum(['side', 'threequarter', 'front', 'top', 'withfox']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'eat', 'hide']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    wire: z.coerce.boolean().optional().catch(undefined),
    at: z.coerce.number().optional().catch(undefined),
    panel: z.coerce.number().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Tortuga — prototype' }] }),
  ssr: false,
  component: Tortuga,
})

function Tortuga() {
  const { view, freeze, paper, flaps, mesh, wire, knobs, clip, at, panel } = Route.useSearch()
  return <TortugaStage view={view} freeze={freeze ?? false} paper={paper} flaps={flaps} mesh={mesh} wire={wire ?? false} knobs={knobs} clip={clip} at={at} panel={panel !== 0} />
}
