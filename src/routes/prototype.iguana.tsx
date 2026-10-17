// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// La iguana: a green iguana piñata as a creature of the piñata garden — an original design, built with the same
// technique as the burro (/prototype/burro) and the cocodrilo (/prototype/cocodrilo).
// ?view=side (profile, facing right) · threequarter (from the front-left, a little above) · front (head-on) · withfox
// (beside the fox) · face (a close three-quarter of the head)
// ?variant=CC (default) | AB | BB | CB | BC | AC — the six kept variants (the user's picks), a shape then the colours it
// wears: shapes A (Iguana verde, the real green iguana), B (Iguanita juguete, the toy), C (Garrobo de fiesta, the crepe
// crest and spiny ringed tail); colours B (mint, lilac and peach), C (the black alebrije). Also picked in the panel's
// Variant menu, which swaps the model in place and keeps the pick here.
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look;
// ?flaps=1|0 — the silhouette flaps on/off; ?knobs=relief:0.6,… — look overrides (see withKnobs in paper/stripPaper.ts).
// ?clip=walk (default) | idle | eat | display — the animation to start with (also picked in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid, for comparison).
// ?freeze=1 holds a clean rest pose for deterministic screenshots; with ?at=<s> it holds the clip at that time instead.
// ?cam=x,y,z and ?target=x,y,z override the view's camera (any angle, for close-ups).
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import type { VARIANTS } from '~/pinata/prototype/iguana/iguana'
import { IguanaStage } from '~/pinata/prototype/iguana/IguanaStage'

export const Route = createFileRoute('/prototype/iguana')({
  validateSearch: z.object({
    view: z.enum(['side', 'threequarter', 'front', 'withfox', 'face']).catch('threequarter'),
    variant: z.enum(['CC', 'AB', 'BB', 'CB', 'BC', 'AC'] as const satisfies typeof VARIANTS).catch('CC'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'eat', 'display']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    at: z.coerce.number().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Iguana — prototype' }] }),
  ssr: false,
  component: Iguana,
})

function Iguana() {
  const { view, variant, freeze, paper, flaps, knobs, clip, mesh, at, cam, target } = Route.useSearch()
  const navigate = Route.useNavigate()
  // a variant picked in the panel: into the URL (replacing the entry, the other params kept), the page stays mounted
  const onVariant = (v: typeof variant) => void navigate({ search: (prev) => ({ ...prev, variant: v }), replace: true })
  return <IguanaStage view={view} variant={variant} onVariant={onVariant} freeze={freeze ?? false} paper={paper} flaps={flaps} mesh={mesh} knobs={knobs} clip={clip} at={at} cam={cam} target={target} />
}
