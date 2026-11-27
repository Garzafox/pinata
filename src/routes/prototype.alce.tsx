// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El alce: the bull moose piñata (Alces alces: a massive shoulder hump, very long legs, a long heavy head with a bulbous
// overhanging muzzle and the bell under the throat, wide palmate antlers) as a creature of the piñata garden — an
// original design, built with the same technique as the venado and the jirafa.
// ?variant=CC (default) | AC | BC — the three kept variants (the user's picks), a shape then the colours it wears: shapes
// A (the real bull), B (a toy moose), C (the fiesta bull), all in C (the alebrije teal with painted antlers). Also
// picked in the panel's Variant menu, which swaps the model in place and keeps the pick here.
// ?view=side (profile, facing right) · threequarter (from the front-right, a little above) · front (head-on) · back
// (from behind) · withfox (next to the fox)
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look;
// ?flaps=1|0 — the mane flaps on/off; ?knobs=relief:0.6,… — look overrides.
// ?clip=walk (default) | idle | eat | bellow — the animation to start with (also picked in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid); ?wire=1 shows the triangles.
// ?panel=0 hides the animation panel. ?freeze=1 holds a clean standing pose for screenshots; with ?at=<s> it holds the
// clip at that time instead.
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import type { VARIANTS } from '~/pinata/prototype/alce/alce'
import { AlceStage } from '~/pinata/prototype/alce/AlceStage'

export const Route = createFileRoute('/prototype/alce')({
  validateSearch: z.object({
    variant: z.enum(['CC', 'AC', 'BC'] as const satisfies typeof VARIANTS).catch('CC'),
    view: z.enum(['side', 'threequarter', 'front', 'back', 'withfox']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'eat', 'bellow']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    wire: z.coerce.boolean().optional().catch(undefined),
    at: z.coerce.number().optional().catch(undefined),
    panel: z.coerce.number().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Alce — prototype' }] }),
  ssr: false,
  component: Alce,
})

function Alce() {
  const { variant, view, freeze, paper, flaps, mesh, wire, knobs, clip, at, panel } = Route.useSearch()
  const navigate = Route.useNavigate()
  // a variant picked in the panel: into the URL (replacing the entry, the other params kept), the page stays mounted
  const onVariant = (v: typeof variant) => void navigate({ search: (prev) => ({ ...prev, variant: v }), replace: true })
  return (
    <AlceStage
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
      panel={panel !== 0}
    />
  )
}
