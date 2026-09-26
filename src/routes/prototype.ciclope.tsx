// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El cíclope: a neon alebrije lizard spirit of the piñata garden, after the user's photo of a hand-painted Oaxacan
// alebrije (one enormous eye in violet lids, a fan of neon leaves, a spiral tail) — an original design, built with the
// same technique as the fox (/prototype/pretztail), the colibrí and the burro.
// ?view=side (profile, facing right) · threequarter (from the front-left, a little above) · front (head-on) · withfox (next to the fox)
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look; ?flaps=1|0 — the silhouette flaps on/off;
// ?knobs=relief:0.6,… — look overrides (see withKnobs in paper/stripPaper.ts).
// ?clip=walk (default) | idle | eat | display | climb | throw | laser — the animation to start with (also picked in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid, for comparison).
// ?freeze=1 holds a clean standing pose for deterministic screenshots; with ?at=<s> it holds the clip at that time instead.
// ?cam=x,y,z and ?target=x,y,z override the view's camera (any angle, for close-ups).
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { CiclopeStage } from '~/pinata/prototype/ciclope/CiclopeStage'

export const Route = createFileRoute('/prototype/ciclope')({
  validateSearch: z.object({
    view: z.enum(['side', 'threequarter', 'front', 'withfox']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'eat', 'display', 'climb', 'throw', 'laser']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    at: z.coerce.number().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Cíclope — prototype' }] }),
  ssr: false,
  component: Ciclope,
})

function Ciclope() {
  const { view, freeze, paper, flaps, mesh, knobs, clip, at, cam, target } = Route.useSearch()
  return <CiclopeStage view={view} freeze={freeze ?? false} paper={paper} flaps={flaps} mesh={mesh} knobs={knobs} clip={clip} at={at} cam={cam} target={target} />
}
