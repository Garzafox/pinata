// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El toro: the vaca's bull, a proud, heavy-fronted, gruff-but-friendly piñata of the garden (no bullfight props) —
// an original design, built with the same technique as the vaca (/prototype/vaca).
// ?variant=alebrije (default) | negro | colorado — the three kept variants (the user's pick from round 1): one shape,
// the torito de fiesta (a tall morrillo, wide sweeping horns, crepe streamers off the hump and a streamer switch), in
// three palettes, also picked in the animation panel's Variant menu, which swaps the model in place and keeps the pick
// here: negro (blue-charcoal, a cream muzzle ring, fuchsia/marigold bands, the red and green divisa rosette) ·
// colorado (terracotta, cream muzzle and belly, turquoise/yellow bands, a brass nose ring) · alebrije (cobalt, a
// marigold muzzle ring, papel-picado bands, fuchsia horn bands).
// ?view=side (profile, facing right) · threequarter · front (head-on) · withfox (next to the fox)
// ?paper=relief (default) | tiles | strips; ?flaps=1|0; ?knobs=relief:0.6,…
// ?clip=walk (default) | idle | eat | escarbar — the animation to start with (also picked in the panel).
// ?mesh=simple (default) | full; ?wire=1 shows the triangles.
// ?freeze=1 holds a clean standing pose for screenshots; with ?at=<s> it holds the clip at that time instead.
// ?cam=x,y,z and ?target=x,y,z override the view's camera.
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { z } from 'zod'
import { ToroStage } from '~/pinata/prototype/toro/ToroStage'

export const Route = createFileRoute('/prototype/toro')({
  validateSearch: z.object({
    variant: z.enum(['negro', 'colorado', 'alebrije']).catch('alebrije'),
    view: z.enum(['side', 'threequarter', 'front', 'withfox']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'eat', 'escarbar']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    wire: z.coerce.boolean().optional().catch(undefined),
    at: z.coerce.number().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Toro — prototype' }] }),
  ssr: false,
  component: Toro,
})

function Toro() {
  const { variant, view, freeze, paper, flaps, mesh, wire, knobs, clip, at, cam, target } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  // a variant picked in the panel: into the URL (replacing the entry, the other params kept), the page stays mounted
  const onVariant = (v: typeof variant) => void navigate({ search: (prev) => ({ ...prev, variant: v }), replace: true })
  return (
    <ToroStage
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
    />
  )
}
