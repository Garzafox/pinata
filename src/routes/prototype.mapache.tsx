// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El mapache: a common raccoon (Procyon lotor, the one that raids Monterrey's gardens at night) as a creature of the
// piñata garden — an original design, built with the same technique as the fox (/prototype/pretztail) and the oso.
// ?variant=CB (default: Mapache de fiesta, round 1's shape C in palette B's pastels) | AB (Mapache real, shape A in the
// same pastels) — the user's two kept variants, also picked in the animation panel.
// ?view=side (profile, facing right) · threequarter (from the front-right, a little above) · front (head-on) · withfox (next to the fox)
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look; ?flaps=1|0 — the silhouette flaps on/off;
// ?knobs=relief:0.6,… — look overrides (see withKnobs in paper/stripPaper.ts).
// ?clip=walk (default) | idle | eat | stand — the animation to start with (also picked in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid, for comparison); ?wire=1 shows the triangles.
// ?freeze=1 holds a clean standing pose for deterministic screenshots; with ?at=<s> it holds the clip at that time instead.
// ?cam=x,y,z and ?target=x,y,z override the view's camera (any angle, for close-ups); ?food=0 hides the eat clip's
// fruit (to check the open mouth behind it).
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { z } from 'zod'
import { MapacheStage } from '~/pinata/prototype/mapache/MapacheStage'

export const Route = createFileRoute('/prototype/mapache')({
  validateSearch: z.object({
    view: z.enum(['side', 'threequarter', 'front', 'withfox']).catch('threequarter'),
    variant: z.enum(['CB', 'AB']).catch('CB'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'eat', 'stand']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    wire: z.coerce.boolean().optional().catch(undefined),
    at: z.coerce.number().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
    food: z.coerce.number().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Mapache — prototype' }] }),
  ssr: false,
  component: Mapache,
})

function Mapache() {
  const { view, variant, freeze, paper, flaps, mesh, wire, knobs, clip, at, cam, target, food } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  // a variant picked in the panel: into the URL (replacing the entry, the other params kept), the page stays mounted
  const onVariant = (v: typeof variant) => void navigate({ search: (prev) => ({ ...prev, variant: v }), replace: true })
  return (
    <MapacheStage
      view={view}
      variant={variant}
      onVariant={onVariant}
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
      food={food !== 0}
    />
  )
}
