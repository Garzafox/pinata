// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// La ardilla: a tree squirrel (the eastern fox squirrel / Allen's squirrel of Nuevo León's parks) as a creature of the
// piñata garden — an original design, built with the same technique as the fox (/prototype/pretztail) and the canguro
// (/prototype/canguro). It sits up on its haunches with a bushy plume tail in an S over its back; it bounds, eats a nut
// held in both paws, and flags its tail in alarm.
// One design: the real fox squirrel's shape with a big plume edged in crepe flecos and a curled tip, in caramel and
// butter cream with pastel bands.
// ?view=side (profile, facing right) · threequarter (from the front-left, a little above) · front (head-on) · withfox (next to the fox)
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look; ?flaps=1|0 — the silhouette flaps on/off;
// ?knobs=relief:0.6,… — look overrides (see withKnobs in paper/stripPaper.ts).
// ?clip=bound (default) | idle | eat | alarma — the animation to start with (also picked in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid, for comparison).
// ?freeze=1 holds a clean sitting pose for deterministic screenshots; with ?at=<s> it holds the clip at that time instead.
// ?cam=x,y,z and ?target=x,y,z override the view's camera (any angle, for close-ups).
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { ArdillaStage } from '~/pinata/prototype/ardilla/ArdillaStage'

export const Route = createFileRoute('/prototype/ardilla')({
  validateSearch: z.object({
    view: z.enum(['side', 'threequarter', 'front', 'withfox']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['bound', 'idle', 'eat', 'alarma']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    at: z.coerce.number().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Ardilla — prototype' }] }),
  ssr: false,
  component: Ardilla,
})

function Ardilla() {
  const { view, freeze, paper, flaps, mesh, knobs, clip, at, cam, target } = Route.useSearch()
  return (
    <ArdillaStage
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
