// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El gorila: a silverback piñata for the piñata garden, a knuckle-walker — an original design, built with the same
// technique as the fox (/prototype/pretztail) and the burro (/prototype/burro). Walking on the spot.
// ?view=side (profile, facing right) · threequarter (from the front-right, a little above) · front (head-on) · withfox (next to the fox)
// ?palette=lomo (slate-indigo, default) | azul (a richer slate-blue) | ciruela (plum, with a chest plate) — the colours to pick from.
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look; ?flaps=1|0 — the silhouette flaps and crest cards on/off;
// ?knobs=relief:0.6,… — look overrides (see withKnobs in paper/stripPaper.ts).
// ?clip=walk (default) | idle | eat | chestbeat — the animation to start with (also picked in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid, for comparison); ?wire=1 shows the triangles.
// ?freeze=1 holds a clean standing pose for deterministic screenshots; with ?at=<s> it holds the clip at that time instead.
// ?cam=x,y,z and ?target=x,y,z override the view's camera (any angle, for close-ups). ?iris=<hex> tries an eye colour.
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { GorilaStage } from '~/pinata/prototype/gorila/GorilaStage'

export const Route = createFileRoute('/prototype/gorila')({
  validateSearch: z.object({
    view: z.enum(['side', 'threequarter', 'front', 'withfox']).catch('threequarter'),
    palette: z.enum(['lomo', 'azul', 'ciruela']).catch('lomo'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'eat', 'chestbeat']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    wire: z.coerce.boolean().optional().catch(undefined),
    at: z.coerce.number().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
    iris: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Gorila — prototype' }] }),
  ssr: false,
  component: Gorila,
})

function Gorila() {
  const { view, palette, freeze, paper, flaps, mesh, wire, knobs, clip, at, cam, target, iris } = Route.useSearch()
  return (
    <GorilaStage
      view={view}
      palette={palette}
      freeze={freeze ?? false}
      paper={paper}
      flaps={flaps}
      mesh={mesh}
      wire={wire ?? false}
      knobs={knobs}
      clip={clip}
      at={at}
      cam={cam}
      target={target}
      iris={iris}
    />
  )
}
