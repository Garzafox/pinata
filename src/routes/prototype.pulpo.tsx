// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El pulpo: a Caribbean reef octopus (Octopus briareus, of the Gulf of Mexico and the Yucatán reefs) as a piñata garden
// creature, floating through the air above the grass like the medusa, the koi and the tiburón — an original design,
// built with the same technique as the fox (/prototype/pretztail) and the burro.
// No face on the mantle: its look is its eyes and brows; its mouth is the real one, under the arm crown, the beak inside
// (see it from ?view=below or ?view=mouth), and it opens in the eat clip.
// ?variant=CB (default) | AA | BA | CA | BB | AB — the six kept variants (the user's picks from round 1's mix sheet),
// also picked in the animation panel's Variant menu, which swaps the model in place and keeps the pick here. The first
// letter is the shape: A 'Pulpo de arrecife' (the real reef octopus: a big mantle, long slender arms) · B 'Pulpito
// juguete' (a toy: a big round mantle, big eyes, short chunky arms with fat curled tips) · C 'Pulpo de fiesta' (A with
// longer flowing curled arms ending in paper streamers, a ruffled web edge); the second the colours: A coral-rust with
// cream suckers and turquoise rings · B bubblegum pink and lilac.
// ?view=side (the left, whole) · threequarter (from the front-left, a little above) · front (head-on) · withfox (beside
// the fox) · below (from under and in front) · face (close on the eyes) · mouth (low and close under the crown)
// ?paper=relief (default) | tiles | strips; ?flaps=1|0; ?knobs=relief:0.6,… (see withKnobs in paper/stripPaper.ts).
// ?clip=swim (default: the jet) | idle | eat | tinta — the animation to start with (also picked in the panel).
// ?mesh=simple (default) | full. ?freeze=1 holds a clean rest pose; with ?at=<s> it holds the clip at that time.
// ?cam=x,y,z and ?target=x,y,z override the view's camera.
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { z } from 'zod'
import { PulpoStage } from '~/pinata/prototype/pulpo/PulpoStage'

export const Route = createFileRoute('/prototype/pulpo')({
  validateSearch: z.object({
    view: z.enum(['side', 'threequarter', 'front', 'withfox', 'below', 'face', 'mouth']).catch('threequarter'),
    variant: z.enum(['CB', 'AA', 'BA', 'CA', 'BB', 'AB']).catch('CB'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['swim', 'idle', 'eat', 'tinta']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    at: z.coerce.number().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Pulpo — prototype' }] }),
  ssr: false,
  component: Pulpo,
})

function Pulpo() {
  const { view, variant, freeze, paper, flaps, knobs, clip, mesh, at, cam, target } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  // a variant picked in the panel: into the URL (replacing the entry, the other params kept), the page stays mounted
  const onVariant = (v: typeof variant) => void navigate({ search: (prev) => ({ ...prev, variant: v }), replace: true })
  return <PulpoStage view={view} variant={variant} onVariant={onVariant} freeze={freeze ?? false} paper={paper} flaps={flaps} mesh={mesh} knobs={knobs} clip={clip} at={at} cam={cam} target={target} />
}
