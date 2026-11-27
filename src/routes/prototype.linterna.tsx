// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El pez linterna: a deep-sea anglerfish as a piñata garden creature, hanging in the air with its lure glowing — an
// original design, built with the same technique as the tiburón (/prototype/tiburon) and the koi (/prototype/koi).
// ?variant=A (default: the humpback anglerfish) | B (a toy) | C (the goosefish's flat frying-pan plan) — the shape.
// ?palette=A (abyss black-indigo, a cyan lure) | B (pastel lilac and bubblegum, a marigold lure) | C (fiesta teal with
// marigold and fuchsia blotches, a magenta lure) — the colours, default the shape's own (?variant=B&palette=C is B's
// shape in C's colours). All nine pairings are kept as permanent options, picked in the panel's Shape and Colours menus.
// ?view=side (the left side, whole) · threequarter (from the front-left, a little above) · front (head-on) · withfox
// ?paper=relief (default) | tiles | strips; ?flaps=1|0; ?knobs=relief:0.6,… (see withKnobs in paper/stripPaper.ts).
// ?clip=swim (default: sculling in place) | idle (the lure's figure eight) | eat (a paper shrimp, the jaw snapping wide) |
// flash (the lure flares and whips round) — the animation to start with (also picked in the panel).
// ?mesh=simple (default) | full. ?freeze=1 holds a clean rest pose; with ?at=<s> it holds the clip at that time.
// ?cam=x,y,z and ?target=x,y,z override the view's camera.
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import type { VARIANTS as BUILDER_VARIANTS } from '~/pinata/prototype/linterna/linterna'
import { LinternaStage } from '~/pinata/prototype/linterna/LinternaStage'

/** the builder's variants, spelled out so the route tree needs no builder; tsc fails here when they drift */
const VARIANTS = ['A', 'B', 'C'] as const satisfies typeof BUILDER_VARIANTS

export const Route = createFileRoute('/prototype/linterna')({
  validateSearch: z.object({
    variant: z.enum(VARIANTS).catch('A'),
    palette: z.enum(VARIANTS).optional().catch(undefined),
    view: z.enum(['side', 'threequarter', 'front', 'withfox']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['swim', 'idle', 'eat', 'flash']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    at: z.coerce.number().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Pez linterna — prototype' }] }),
  ssr: false,
  component: Linterna,
})

function Linterna() {
  const { variant, palette, view, freeze, paper, flaps, knobs, clip, mesh, at, cam, target } = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <LinternaStage
      view={view}
      variant={variant}
      palette={palette ?? variant}
      onPick={(pick) => void navigate({ search: (prev) => ({ ...prev, ...pick }), replace: true })}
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
