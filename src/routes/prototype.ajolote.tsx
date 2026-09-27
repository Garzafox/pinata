// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El ajolote: the Mexican axolotl as a creature of the piñata garden — an original design, built with the same
// technique as the fox (/prototype/pretztail), the colibrí (/prototype/colibri) and the burro (/prototype/burro).
// Walking on the spot (or swimming, or resting), with the animation panel.
// ?view=side (profile, facing right) · threequarter (from the front-left, a little above) · front (head-on) · top (from
// above, a little in front) · withfox (next to the fox)
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look; ?flaps=1|0 — the silhouette flaps and paper cards on/off;
// ?knobs=relief:0.6,… — look overrides (see withKnobs in paper/stripPaper.ts).
// ?clip=walk (default) | swim | idle | eat — the animation to start with (also picked in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid, for comparison).
// ?freeze=1 holds a still pose (a slight S through the body) for deterministic screenshots; with ?at=<s> it holds the clip
// at that time instead. ?cam=x,y,z and ?target=x,y,z override the view's camera (any angle, for close-ups).
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { AjoloteStage } from '~/pinata/prototype/ajolote/AjoloteStage'

export const Route = createFileRoute('/prototype/ajolote')({
  validateSearch: z.object({
    view: z.enum(['side', 'threequarter', 'front', 'top', 'withfox']).catch('threequarter'),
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
  head: () => ({ meta: [{ title: 'Ajolote — prototype' }] }),
  ssr: false,
  component: Ajolote,
})

function Ajolote() {
  const { view, freeze, paper, flaps, knobs, clip, mesh, at, cam, target } = Route.useSearch()
  return <AjoloteStage view={view} freeze={freeze ?? false} paper={paper} flaps={flaps} knobs={knobs} clip={clip} mesh={mesh} at={at} cam={cam} target={target} />
}
