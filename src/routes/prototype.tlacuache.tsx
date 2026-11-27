// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El tlacuache: the Virginia opossum (Mexico's tlacuache, who stole fire for people) as a creature of the piñata garden
// — an original design, built with the same technique as the fox (/prototype/pretztail) and the rata. It ambles with a
// waddle, sniffs and curls its tail, eats a tuna with its long jaw, and plays dead.
// The real Virginia opossum in its real colours (grizzled grey, white face, black ears and legs, pink nose, hands, tail).
// ?view=side (profile, facing right) · threequarter (from the front-right, a little above) · front (head-on) · withfox (next to the fox)
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look;
// ?flaps=1|0 — the silhouette flaps on/off; ?knobs=relief:0.6,… — look overrides (see withKnobs in paper/stripPaper.ts).
// ?clip=walk (default: the amble) | idle | eat | muerto (playing dead) — the animation to start with (also in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid, for comparison).
// ?freeze=1 holds a clean standing pose for deterministic screenshots; with ?at=<s> it holds the clip at that time instead.
// ?cam=x,y,z and ?target=x,y,z override the view's camera (any angle, for close-ups).
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { TlacuacheStage } from '~/pinata/prototype/tlacuache/TlacuacheStage'

export const Route = createFileRoute('/prototype/tlacuache')({
  validateSearch: z.object({
    view: z.enum(['side', 'threequarter', 'front', 'withfox']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'eat', 'muerto']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    at: z.coerce.number().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Tlacuache — prototype' }] }),
  ssr: false,
  component: Tlacuache,
})

function Tlacuache() {
  const { view, freeze, paper, flaps, mesh, knobs, clip, at, cam, target } = Route.useSearch()
  return (
    <TlacuacheStage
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
