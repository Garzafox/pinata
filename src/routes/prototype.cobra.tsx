// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// La cobra: a cobra as a piñata garden creature — an original design, built with the cascabel's snake recipe
// (/prototype/cascabel): a spine chain, a hood on rib bones that folds flat and spreads, a wide gape.
// ?variant=AA (default) | AB | AC — the three kept variants (the user's picks), all the spectacled Indian cobra (true
// proportions, a wide spoon hood) in a palette: AA tan with the black-and-cream spectacle, AB pastel lilac with a mint
// spectacle, AC the fiesta king cobra's olive-black with cream chevrons and a marigold and fuchsia throat. Also picked in
// the panel's Variant menu, which recolours the model in place and keeps the pick here.
// ?view=threequarter (default) · side (from its left, above: the S on the ground) · front (head-on to the hood) · back
// (behind the hood: the spectacle) · withfox (beside the fox)
// ?paper=relief (default) | tiles | strips; ?flaps=1|0 (default: off); ?knobs=relief:0.6,… (see withKnobs in
// paper/stripPaper.ts).
// ?clip=slither (default) | idle | eat | coil | hood — the animation to start with (also picked in the panel).
// ?mesh=simple (default) | full. ?freeze=1 holds the reared display pose; with ?at=<s> it holds the clip at that time.
// ?cam=x,y,z and ?target=x,y,z override the view's camera.
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import type { VARIANTS } from '~/pinata/prototype/cobra/cobra'
import { CobraStage } from '~/pinata/prototype/cobra/CobraStage'

export const Route = createFileRoute('/prototype/cobra')({
  validateSearch: z.object({
    variant: z.enum(['AA', 'AB', 'AC'] as const satisfies typeof VARIANTS).catch('AA'),
    view: z.enum(['side', 'threequarter', 'front', 'back', 'withfox']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['slither', 'idle', 'eat', 'coil', 'hood']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    at: z.coerce.number().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Cobra — prototype' }] }),
  ssr: false,
  component: Cobra,
})

function Cobra() {
  const { variant, view, freeze, paper, flaps, knobs, clip, mesh, at, cam, target } = Route.useSearch()
  const navigate = Route.useNavigate()
  // a variant picked in the panel: into the URL (replacing the entry, the other params kept), the page stays mounted
  const onVariant = (v: typeof variant) => void navigate({ search: (prev) => ({ ...prev, variant: v }), replace: true })
  return (
    <CobraStage
      view={view}
      variant={variant}
      onVariant={onVariant}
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
