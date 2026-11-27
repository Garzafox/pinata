// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// La foca: a seal hauled out on the garden lawn (the harbor seal of Baja California and the California sea lion) as a
// creature of the piñata garden — an original design, built with the same technique as the fox (/prototype/pretztail),
// the burro and the lobo.
// ?variant=AA (default) | AB | AC | BA | BB | BC — the six kept variants (the user's picks), a shape then the colours it
// wears: shapes A (Foca común, the real harbor seal, a spindle lying low), B (Foquita, a toy pup, round, a big head);
// colours A (silver with ring spots), B (harp pup white and lilac), C (caramel fiesta). Also picked in the panel's
// Variant menu, which swaps the model in place and keeps the pick here.
// ?view=side (profile, facing right) · threequarter (from the front-right, a little above) · front (head-on) · back
// (from behind) · withfox (next to the fox)
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look;
// ?flaps=1|0 — the silhouette flaps and whiskers on/off; ?knobs=relief:0.6,… — look overrides.
// ?clip=walk (default: the galumph) | idle | eat | bark — the animation to start with (also picked in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid); ?wire=1 shows the triangles.
// ?panel=0 hides the animation panel. ?freeze=1 holds a clean lying pose for screenshots; with ?at=<s> it holds the
// clip at that time instead.
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import type { VARIANTS } from '~/pinata/prototype/foca/foca'
import { FocaStage } from '~/pinata/prototype/foca/FocaStage'

export const Route = createFileRoute('/prototype/foca')({
  validateSearch: z.object({
    variant: z.enum(['AA', 'AB', 'AC', 'BA', 'BB', 'BC'] as const satisfies typeof VARIANTS).catch('AA'),
    view: z.enum(['side', 'threequarter', 'front', 'back', 'withfox']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'eat', 'bark']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    wire: z.coerce.boolean().optional().catch(undefined),
    at: z.coerce.number().optional().catch(undefined),
    panel: z.coerce.number().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Foca — prototype' }] }),
  ssr: false,
  component: Foca,
})

function Foca() {
  const { variant, view, freeze, paper, flaps, mesh, wire, knobs, clip, at, panel } = Route.useSearch()
  const navigate = Route.useNavigate()
  // a variant picked in the panel: into the URL (replacing the entry, the other params kept), the page stays mounted
  const onVariant = (v: typeof variant) => void navigate({ search: (prev) => ({ ...prev, variant: v }), replace: true })
  return (
    <FocaStage
      view={view}
      variant={variant}
      onVariant={onVariant}
      freeze={freeze ?? false}
      paper={paper}
      flaps={flaps}
      mesh={mesh}
      wire={wire}
      knobs={knobs}
      clip={clip}
      at={at}
      panel={panel !== 0}
    />
  )
}
