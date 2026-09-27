// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// La medusa: a jellyfish (a Pacific sea nettle as the base) as a piñata garden creature, floating through the air
// above the grass like the manta and the koi — an original design, built with the same technique as the fox
// (/prototype/pretztail), the manta (/prototype/manta) and the burro.
// NO FACE (the user's call): the bell reads as a real jelly's from every side; its only mouth is the real one, under the
// bell between the oral arms' roots, which opens in the eat clip (see it from ?view=below or ?view=mouth).
// ?variant=CA (default) | BB | CC — the three kept variants (the user's picks from round 2's shape × palette sheet),
// also picked in the animation panel's Variant menu, which swaps the model in place (the clip and its time carry on)
// and keeps the pick here: CA 'Ortiga' (the sea-nettle bell, 16 lappets, long twisting arms and 16 streamers of
// alternating lengths, in the nettle's colours: a marigold dome with maroon stripes all round, fuchsia lappets,
// cream/pink arms, maroon and fuchsia streamers tipped marigold; lantern glass) · BB 'Medusita' (the chunky toy: a
// puffy bell wider than tall, 10 fat lappets, short curly arms, 8 thick streamers whose tips curl gently open, in
// moon-jelly periwinkle with a fuchsia clover on top and a turquoise rim; jelly glass) · CC 'Farolito' (CA's shape in
// piñata bands wrapping the bell: a marigold crown, fuchsia, turquoise with a lime zig-zag, multicolour streamers;
// lantern glass). The glass: jelly = clear, a strong fresnel, the pattern holding the colour · lantern = paper lit from
// inside, a warm glow at dusk.
// ?view=side (the left side, whole) · threequarter (from the front-left, a little above) · front (head-on at eye level)
// · below (from under and in front: the lappet disc, the arms' roots, the mouth) · withfox (beside the fox) · bell (a
// close three-quarter of the bell's side) · mouth (low and close under the bell's front)
// ?paper=relief (default) | tiles | strips (opaque); ?flaps=1|0; ?knobs=relief:0.6,… (see withKnobs in
// paper/stripPaper.ts).
// ?clip=swim (default: pulsing along) | idle | eat | twirl — the animation to start with (also picked in the panel).
// ?mesh=simple (default) | full. ?freeze=1 holds a clean rest pose; with ?at=<s> it holds the clip at that time.
// ?cam=x,y,z and ?target=x,y,z override the view's camera.
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { z } from 'zod'
import { MedusaStage } from '~/pinata/prototype/medusa/MedusaStage'

export const Route = createFileRoute('/prototype/medusa')({
  validateSearch: z.object({
    view: z.enum(['side', 'threequarter', 'front', 'below', 'withfox', 'bell', 'mouth']).catch('threequarter'),
    variant: z.enum(['CA', 'BB', 'CC']).catch('CA'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['swim', 'idle', 'eat', 'twirl']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    at: z.coerce.number().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Medusa — prototype' }] }),
  ssr: false,
  component: Medusa,
})

function Medusa() {
  const { view, variant, freeze, paper, flaps, knobs, clip, mesh, at, cam, target } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  // a variant picked in the panel: into the URL (replacing the entry, the other params kept), the page stays mounted
  const onVariant = (v: typeof variant) => void navigate({ search: (prev) => ({ ...prev, variant: v }), replace: true })
  return <MedusaStage view={view} variant={variant} onVariant={onVariant} freeze={freeze ?? false} paper={paper} flaps={flaps} mesh={mesh} knobs={knobs} clip={clip} at={at} cam={cam} target={target} />
}
