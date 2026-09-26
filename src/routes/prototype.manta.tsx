// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// La manta: a manta ray as a piñata garden creature, flying slowly through the air above the grass — an original
// design, built with the same technique as the fox (/prototype/pretztail), the colibrí and the tiburón
// (/prototype/tiburon).
// The reef glider (broad wings, a big head, straight horns, a round cream collar) in Noche: a charcoal back, plain
// wings, dorsal spots in cream, marigold and turquoise over the back and out across the wings, a ringed tail.
// ?view=side (the left side, whole) · threequarter (from the front-left, a little above) · front (head-on, a little
// under the eye line) · top (from above: the diamond) · withfox (beside the fox) · face (a close three-quarter of the head)
// ?paper=relief (default) | tiles | strips; ?flaps=1|0; ?knobs=relief:0.6,… (see withKnobs in paper/stripPaper.ts).
// ?clip=swim (default: flying) | idle | eat | somersault — the animation to start with (also picked in the panel).
// ?mesh=simple (default) | full. ?freeze=1 holds a clean rest pose; with ?at=<s> it holds the clip at that time.
// ?cam=x,y,z and ?target=x,y,z override the view's camera.
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { MantaStage } from '~/pinata/prototype/manta/MantaStage'

export const Route = createFileRoute('/prototype/manta')({
  validateSearch: z.object({
    view: z.enum(['side', 'threequarter', 'front', 'top', 'withfox', 'face']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['swim', 'idle', 'eat', 'somersault']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    at: z.coerce.number().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Manta — prototype' }] }),
  ssr: false,
  component: Manta,
})

function Manta() {
  const { view, freeze, paper, flaps, knobs, clip, mesh, at, cam, target } = Route.useSearch()
  return <MantaStage view={view} freeze={freeze ?? false} paper={paper} flaps={flaps} mesh={mesh} knobs={knobs} clip={clip} at={at} cam={cam} target={target} />
}
