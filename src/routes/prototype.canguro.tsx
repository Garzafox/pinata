// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El canguro: a kangaroo (a red / eastern grey kangaroo) as a creature of the piñata garden — an original design, built
// with the same technique as the fox (/prototype/pretztail) and the venado (/prototype/venado). Standing upright on its
// long feet and tail, it hops, grazes on its forepaws and boxes.
// One shape, 'Canguito' (a toy: big head, round pear, chunky tail). ?scheme=lavanda (default: lavender grey, cream
// belly, a fuchsia/cobalt/marigold collar) | alebrije (turquoise, a marigold underside, a zig-zag collar, a chevron
// tail) — the colours, also picked in the animation panel's menu, which swaps the model in place.
// ?view=side (profile, facing right) · threequarter (from the front-left, a little above) · front (head-on) · withfox (next to the fox)
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look; ?flaps=1|0 — the silhouette flaps on/off;
// ?knobs=relief:0.6,… — look overrides (see withKnobs in paper/stripPaper.ts).
// ?clip=hop (default) | idle | eat | box — the animation to start with (also picked in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid, for comparison).
// ?freeze=1 holds a clean standing pose for deterministic screenshots; with ?at=<s> it holds the clip at that time instead.
// ?cam=x,y,z and ?target=x,y,z override the view's camera (any angle, for close-ups).
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { z } from 'zod'
import { CanguroStage } from '~/pinata/prototype/canguro/CanguroStage'

export const Route = createFileRoute('/prototype/canguro')({
  validateSearch: z.object({
    scheme: z.enum(['lavanda', 'alebrije']).catch('lavanda'),
    view: z.enum(['side', 'threequarter', 'front', 'withfox']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['hop', 'idle', 'eat', 'box']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    at: z.coerce.number().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Canguro — prototype' }] }),
  ssr: false,
  component: Canguro,
})

function Canguro() {
  const { scheme, view, freeze, paper, flaps, mesh, knobs, clip, at, cam, target } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  // a scheme picked in the panel: into the URL (replacing the entry, the other params kept), the page stays mounted
  const onScheme = (v: typeof scheme) => void navigate({ search: (prev) => ({ ...prev, scheme: v }), replace: true })
  return (
    <CanguroStage
      view={view}
      scheme={scheme}
      onScheme={onScheme}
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
