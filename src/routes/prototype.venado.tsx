// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El venado: the buck of the white-tailed deer piñata (venado cola blanca: a tawny canela coat, a thick muscled neck,
// a festive rack with paper ribbons, bold bands and a big white flag tail) as a creature of the piñata garden — an
// original design, built with the same technique as the fox (/prototype/pretztail), the vaca and the caballo. The doe
// is /prototype/cierva (the same stage, builder, rig and clips).
// ?view=side (profile, facing right) · threequarter (from the front-right, a little above) · front (head-on) · back
// (from behind) · withfox (next to the fox)
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look;
// ?flaps=1|0 — the silhouette flaps and paper cards on/off; ?knobs=relief:0.6,… — look overrides.
// ?clip=walk (default) | idle | eat | bound — the animation to start with (also picked in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid); ?wire=1 shows the triangles.
// ?panel=0 hides the animation panel. ?freeze=1 holds a clean standing pose for screenshots; with ?at=<s> it holds the
// clip at that time instead.
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { VenadoStage } from '~/pinata/prototype/venado/VenadoStage'

export const Route = createFileRoute('/prototype/venado')({
  validateSearch: z.object({
    view: z.enum(['side', 'threequarter', 'front', 'back', 'withfox']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'eat', 'bound']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    wire: z.coerce.boolean().optional().catch(undefined),
    at: z.coerce.number().optional().catch(undefined),
    panel: z.coerce.number().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Venado — prototype' }] }),
  ssr: false,
  component: Venado,
})

function Venado() {
  const { view, freeze, paper, flaps, mesh, wire, knobs, clip, at, panel } = Route.useSearch()
  return (
    <VenadoStage view={view} sex="macho" freeze={freeze ?? false} paper={paper} flaps={flaps} mesh={mesh} wire={wire ?? false} knobs={knobs} clip={clip} at={at} panel={panel !== 0} />
  )
}
