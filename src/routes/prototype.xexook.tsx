// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El xexook: an alebrije sea-monster of the piñata garden, after the user's own papier-mâché figure (a mantis-shrimp
// body, a giant clam for a head, three goblin-shark heads on long necks rising out of the clam: a hydra) — an original
// design, built with the same technique as the fox (/prototype/pretztail), the colibrí and the burro.
// ?view=side (profile, facing right) · threequarter (from the front-left, a little above) · front (head-on) · top (from
// above, the head up) · withfox (next to the fox)
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look; ?flaps=1|0 — the silhouette flaps on/off;
// ?knobs=relief:0.6,… — look overrides (see withKnobs in paper/stripPaper.ts).
// ?clip=walk (default) | idle | swim | eat | strike | hide — the animation to start with (also picked in the panel).
// ?freeze=1 holds a clean standing pose for deterministic screenshots; with ?at=<s> it holds the clip at that time instead.
// ?cam=x,y,z and ?target=x,y,z override the view's camera (any angle, for close-ups).
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { XexookStage } from '~/pinata/prototype/xexook/XexookStage'

export const Route = createFileRoute('/prototype/xexook')({
  validateSearch: z.object({
    view: z.enum(['side', 'threequarter', 'front', 'top', 'withfox']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'swim', 'eat', 'strike', 'hide']).optional().catch(undefined),
    at: z.coerce.number().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Xexook — prototype' }] }),
  ssr: false,
  component: Xexook,
})

function Xexook() {
  const { view, freeze, paper, flaps, knobs, clip, at, cam, target } = Route.useSearch()
  return <XexookStage view={view} freeze={freeze ?? false} paper={paper} flaps={flaps} knobs={knobs} clip={clip} at={at} cam={cam} target={target} />
}
