// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// La cascabel: a western diamondback rattlesnake as a piñata garden creature — an original design, built with the same
// technique as the fox (/prototype/pretztail), the tiburón and the cocodrilo. The first piñata with no legs.
// One design: the slim long body and wedge head of round 1's 'Alebrije', in the classic diamondback paint.
// ?view=side (from its left, above: the S shows) · threequarter (front-left, a little above) · front (head-on, a
// little above) · withfox (beside the fox) · top (from above: the S and the pattern down the back)
// ?paper=relief (default) | tiles | strips; ?flaps=1|0 (default: off); ?knobs=relief:0.6,… (see withKnobs in
// paper/stripPaper.ts).
// ?clip=slither (default) | idle | rattle | eat | coil | jump | spit — the animation to start with (also picked in the panel).
// ?mesh=simple (default) | full. ?freeze=1 holds the display pose; with ?at=<s> it holds the clip at that time.
// ?cam=x,y,z and ?target=x,y,z override the view's camera.
// ?variant=A (default) | B | C — the jump's take (pass 5): A 'Flecha' (a spring-open arrow), B 'Resorte alto' (a high
// parabola down onto the rat), C 'Latigazo' (uncoiling like a whip into a rising leap).
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { CascabelStage } from '~/pinata/prototype/cascabel/CascabelStage'

export const Route = createFileRoute('/prototype/cascabel')({
  validateSearch: z.object({
    view: z.enum(['side', 'threequarter', 'front', 'withfox', 'top']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['slither', 'idle', 'rattle', 'eat', 'coil', 'jump', 'spit']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    at: z.coerce.number().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
    variant: z.enum(['A', 'B', 'C']).catch('A'),
  }),
  head: () => ({ meta: [{ title: 'Cascabel — prototype' }] }),
  ssr: false,
  component: Cascabel,
})

function Cascabel() {
  const { view, freeze, paper, flaps, knobs, clip, mesh, at, cam, target, variant } = Route.useSearch()
  return <CascabelStage view={view} freeze={freeze ?? false} paper={paper} flaps={flaps} mesh={mesh} knobs={knobs} clip={clip} at={at} cam={cam} target={target} variant={variant} />
}
