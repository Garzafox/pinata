// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El cocodrilo: a friendly crocodile piñata as a creature of the piñata garden — an original design, built with the
// same technique as the fox (/prototype/pretztail), the colibrí (/prototype/colibri) and the burro (/prototype/burro).
// ?view=side (profile, facing right) · threequarter (from the front-left, a little above) · front (head-on) · withfox
// (beside the fox) · face (a close three-quarter of the head)
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look;
// ?flaps=1|0 — the silhouette flaps on/off; ?knobs=relief:0.6,… — look overrides (see withKnobs in paper/stripPaper.ts).
// ?clip=walk (default: the high walk) | swim | idle | eat — the animation to start with (also picked in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid, for comparison).
// ?freeze=1 holds a clean rest pose for deterministic screenshots; with ?at=<s> it holds the clip at that time instead.
// ?cam=x,y,z and ?target=x,y,z override the view's camera (any angle, for close-ups).
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { CocodriloStage } from '~/pinata/prototype/cocodrilo/CocodriloStage'

export const Route = createFileRoute('/prototype/cocodrilo')({
  validateSearch: z.object({
    view: z.enum(['side', 'threequarter', 'front', 'withfox', 'face']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'swim', 'idle', 'eat']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    at: z.coerce.number().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Cocodrilo — prototype' }] }),
  ssr: false,
  component: Cocodrilo,
})

function Cocodrilo() {
  const { view, freeze, paper, flaps, knobs, clip, mesh, at, cam, target } = Route.useSearch()
  return <CocodriloStage view={view} freeze={freeze ?? false} paper={paper} flaps={flaps} mesh={mesh} knobs={knobs} clip={clip} at={at} cam={cam} target={target} />
}
