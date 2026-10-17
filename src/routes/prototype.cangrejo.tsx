// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El cangrejo: a shore crab (the Sally Lightfoot crab, Grapsus grapsus, of Mexico's Pacific coast) as a creature of the
// piñata garden — a wide domed shell, two claws folded in front of the face, eight jointed legs splayed to the sides,
// eyes on stalks — built with the same technique as the alacrán (/prototype/alacran): a sculpted body and rigid hinged
// pieces.
// ?variant=AC (default) | BC | CC — the kept variants (the user's picks, round 3): every shape in the lilac colours
// (a lilac shell with peach cross-ridges, a peach underside and palms, mint cuffs and stalks). A 'Sally Lightfoot' (flat
// squarish shell, long spread legs, chunky small claws), B 'blue crab' (spined lens shell, one big claw held out to the
// side, swimming paddles), C 'ghost crab' (a deep round-boxed shell high on long legs, tall club eye stalks, two equal
// claws). Also picked in the animation panel.
// ?view=side (profile, facing right) · threequarter (from the front-right, a little above) · front (head-on) · withfox
//   (next to the fox) · face (the face close: eye stalks, mouthplates, claws) · top (from above: the shell, the legs' spread)
// ?clip=walk (default: the sideways scuttle) | idle | eat | wave (the claw display) — the animation to start with.
// ?paper=relief (default) | tiles | strips; ?flaps=1|0; ?knobs=relief:0.6,…; ?mesh=simple (default) | full.
// ?freeze=1 holds a clean standing pose for screenshots; with ?at=<s> it holds the clip at that time instead.
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { CangrejoStage } from '~/pinata/prototype/cangrejo/CangrejoStage'
import type { VARIANTS } from '~/pinata/prototype/cangrejo/cangrejo'

export const Route = createFileRoute('/prototype/cangrejo')({
  validateSearch: z.object({
    variant: z.enum(['AC', 'BC', 'CC'] as const satisfies typeof VARIANTS).catch('AC'),
    view: z.enum(['side', 'threequarter', 'front', 'withfox', 'face', 'top']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    at: z.coerce.number().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'eat', 'wave']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
  }),
  head: () => ({ meta: [{ title: 'Cangrejo — prototype' }] }),
  ssr: false,
  component: Cangrejo,
})

function Cangrejo() {
  const { variant, view, freeze, at, paper, flaps, knobs, clip, mesh } = Route.useSearch()
  const navigate = Route.useNavigate()
  // a variant picked in the panel: into the URL (replacing the entry, the other params kept), the page stays mounted
  const onVariant = (v: typeof variant) => void navigate({ search: (prev) => ({ ...prev, variant: v }), replace: true })
  return (
    <CangrejoStage
      view={view}
      variant={variant}
      onVariant={onVariant}
      freeze={freeze ?? false}
      at={at}
      paper={paper}
      flaps={flaps}
      knobs={knobs}
      clip={clip}
      mesh={mesh}
    />
  )
}
