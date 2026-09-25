// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// La monarca: a monarch butterfly as a creature of the piñata garden — an original design, built with the same technique
// as the fox (/prototype/pretztail) and the colibrí (/prototype/colibri). Hovering, orange-and-black wings beating slowly.
// ?view=side (profile, facing right) · threequarter (from the front-left, a little above) · front (head-on) ·
// top (high above, the whole upper pattern) · withfox (by the fox, at its real size)
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look;
// ?flaps=1|0 — the thorax's ruff and the wing tabs on/off; ?knobs=relief:0.6,… — look overrides (see withKnobs).
// ?clip=flutter (default) | glide | perch — the animation to start with (also picked in the panel).
// ?mesh=simple (default: the thinned body and wings) | full (the mesher's whole grid, for comparison).
// ?freeze=1 holds a fixed pose (wings raised ~26° and fully spread) for deterministic screenshots.
// ?rate=0.3 starts the clip slowed down (the panel's Rate), e.g. for a walk strip that catches a whole wingbeat.
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { MonarcaStage } from '~/pinata/prototype/monarca/MonarcaStage'

export const Route = createFileRoute('/prototype/monarca')({
  validateSearch: z.object({
    view: z.enum(['side', 'threequarter', 'front', 'top', 'withfox']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['flutter', 'glide', 'perch']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    rate: z.coerce.number().min(0.1).max(2.5).optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Monarca — prototype' }] }),
  ssr: false,
  component: Monarca,
})

function Monarca() {
  const { view, freeze, paper, flaps, mesh, knobs, clip, rate } = Route.useSearch()
  return <MonarcaStage view={view} freeze={freeze ?? false} paper={paper} flaps={flaps} mesh={mesh} knobs={knobs} clip={clip} rate={rate} />
}
