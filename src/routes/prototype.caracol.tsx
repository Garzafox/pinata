// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El caracol: a garden snail as a piñata garden creature, gliding on its long foot under a coiled shell — an original
// design, built with the same technique as the fox (/prototype/pretztail) and the burro (/prototype/burro).
// ?variant=A (default: the real garden snail, Cornu aspersum) | B (a toy: a huge ball shell on a chubby body) | C (the
// Mexican tree snail, Orthalicus princeps: a tall cone shell tilted up on a long slim body) — the shape.
// ?palette=A (amber with dark bands and pale flames, grey-beige skin) | B (strawberry-and-cream stripes, mint) | C (white
// with zig-zag flames in fuchsia, turquoise and marigold, violet) — the colours, default the shape's own
// (?variant=B&palette=C is B's shape in C's colours). Both are picked in the panel's Shape and Colours menus too.
// ?view=side (the left side) · threequarter (from the front-left, a little above) · front (head-on) · withfox (beside the
// fox) · face (a close three-quarter of the head) · mouth (close and low at the mouth, for the eat clip)
// ?paper=relief (default) | tiles | strips; ?flaps=1|0; ?knobs=relief:0.6,… (see withKnobs in paper/stripPaper.ts).
// ?clip=glide (default) | idle (the tentacles feel about) | eat (nibbles a paper leaf) | hide (pulls into the shell and
// peeks out) — the animation to start with (also picked in the panel).
// ?mesh=simple (default) | full. ?freeze=1 holds a clean rest pose; with ?at=<s> it holds the clip at that time.
// ?cam=x,y,z and ?target=x,y,z override the view's camera.
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import type { VARIANTS as BUILDER_VARIANTS } from '~/pinata/prototype/caracol/caracol'
import { CaracolStage } from '~/pinata/prototype/caracol/CaracolStage'

/** the builder's variants, spelled out so the route tree needs no builder; tsc fails here when they drift */
const VARIANTS = ['A', 'B', 'C'] as const satisfies typeof BUILDER_VARIANTS

export const Route = createFileRoute('/prototype/caracol')({
  validateSearch: z.object({
    variant: z.enum(VARIANTS).catch('A'),
    palette: z.enum(VARIANTS).optional().catch(undefined),
    view: z.enum(['side', 'threequarter', 'front', 'withfox', 'face', 'mouth']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['glide', 'idle', 'eat', 'hide']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    at: z.coerce.number().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Caracol — prototype' }] }),
  ssr: false,
  component: Caracol,
})

function Caracol() {
  const { variant, palette, view, freeze, paper, flaps, knobs, clip, mesh, at, cam, target } = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <CaracolStage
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
