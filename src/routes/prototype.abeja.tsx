// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// La abeja: a honeybee as a creature of the piñata garden, hovering among the flowers — an original design, built with
// the same technique as the monarca (/prototype/monarca) and the libélula (/prototype/libelula): a bumblebee's shape (a
// big furry barrel, a broad head, short wings) in the honeybee's real colours (gold-brown, amber and near-black).
// ?view=side (profile, facing right) · threequarter (from the front-left, a little above) · front (head-on) ·
// withfox (beside the fox at its back's height, at its real size)
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look;
// ?flaps=1|0 — the fuzz on/off; ?knobs=relief:0.6,… — look overrides (see withKnobs in paper/stripPaper.ts).
// ?clip=fly (default: hovers, the wings buzzing, the legs dangling) | walk (six legs, the tripod gait) | idle (grooms its
// antennae) | eat (lands on a paper flower, the mandibles part, the proboscis laps) | flap (the wings open, beat and
// fold) | waggle (the waggle dance: a figure eight, the abdomen waggling on the run).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid, for comparison).
// ?freeze=1 holds a clean hovering pose for deterministic screenshots; with ?clip= it holds that clip's telling moment,
// or ?at=<s>. ?cam=x,y,z&target=x,y,z (or x_y_z): a camera of its own (close-ups from any side).
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { AbejaStage } from '~/pinata/prototype/abeja/AbejaStage'

export const Route = createFileRoute('/prototype/abeja')({
  validateSearch: z.object({
    view: z.enum(['side', 'threequarter', 'front', 'withfox']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['fly', 'walk', 'idle', 'eat', 'flap', 'waggle']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    at: z.coerce.number().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Abeja — prototype' }] }),
  ssr: false,
  component: Abeja,
})

function Abeja() {
  const { view, freeze, paper, flaps, mesh, knobs, clip, at, cam, target } = Route.useSearch()
  return (
    <AbejaStage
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
