// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// Pretztail (the piñata fox) rebuilt procedurally from three reference images, one route per camera:
// ?view=side (running, side-on) · threequarter (standing, 3/4 from the front-right) · fringe (flying, paper strips).
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look; ?flaps=1|0 — the old fringe strips on/off (default: tiles only);
// ?knobs=stripTile:0.25,alpha:cutout,… — strip look overrides (see withKnobs in paper/stripPaper.ts).
// ?cam=x,y,z,tx,ty,tz — camera position and look-at target (fox space), for close-ups.
// ?clip=idle|walk|run|float|hop — the animation (default: the view's own: side → run, threequarter → idle, fringe → float);
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid, for comparison);
// ?freeze=1 — that animation's still pose, no panel (screenshots); ?t=<s> — paused at that animation time, no panel.
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { PretztailStage } from '~/pinata/prototype/pretztail/PretztailStage'
import type { FOX_CLIPS } from '~/pinata/prototype/pretztail/fox'

export const Route = createFileRoute('/prototype/pretztail')({
  validateSearch: z.object({
    view: z.enum(['side', 'threequarter', 'fringe']).catch('threequarter'),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    freeze: z.coerce.boolean().optional().catch(undefined),
    t: z.coerce.number().optional().catch(undefined),
    clip: z.enum(['idle', 'walk', 'run', 'float', 'hop', 'eat'] as const satisfies typeof FOX_CLIPS).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
  }),
  head: () => ({ meta: [{ title: 'Pretztail — prototype' }] }),
  ssr: false,
  component: Pretztail,
})

function Pretztail() {
  const { view, paper, flaps, knobs, cam, freeze, t, clip, mesh } = Route.useSearch()
  return <PretztailStage view={view} paper={paper} flaps={flaps} knobs={knobs} cam={cam} freeze={freeze ?? false} t={t} clip={clip} mesh={mesh} />
}
