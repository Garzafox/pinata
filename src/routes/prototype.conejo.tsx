// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El conejo: a piñata bunny as a creature of the piñata garden — an original design, built with the same technique as
// the fox (/prototype/pretztail), the colibrí and the burro. Hopping on the spot.
// ?view=side (profile, facing right) · threequarter (from the front-right, a little above) · front (head-on) · withfox (next to the fox)
// ?paper=relief (default) | tiles | strips — the paper look; ?flaps=1|0 — the silhouette flaps and the pom-pom's cards on/off;
// ?knobs=relief:0.6,… — look overrides (see withKnobs in paper/stripPaper.ts).
// ?clip=hop (default) | walk | idle | eat — the animation to start with (also picked in the panel); eat nibbles grass.
// ?mesh=simple (default: the thinned body) | full; ?wire=1 shows the triangles.
// ?freeze=1 holds a clean sitting pose for deterministic screenshots; ?at=0.4 holds the clip at that time (s), for motion
// frames (panel hidden).
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { ConejoStage } from '~/pinata/prototype/conejo/ConejoStage'

export const Route = createFileRoute('/prototype/conejo')({
  validateSearch: z.object({
    view: z.enum(['side', 'threequarter', 'front', 'withfox']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['hop', 'walk', 'idle', 'eat']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    wire: z.coerce.boolean().optional().catch(undefined),
    at: z.coerce.number().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Conejo — prototype' }] }),
  ssr: false,
  component: Conejo,
})

function Conejo() {
  const { view, freeze, paper, flaps, mesh, wire, knobs, clip, at } = Route.useSearch()
  return <ConejoStage view={view} freeze={freeze ?? false} paper={paper} flaps={flaps} mesh={mesh} wire={wire ?? false} knobs={knobs} clip={clip} at={at} />
}
