// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El dragón de Komodo: a Komodo dragon piñata as a creature of the piñata garden — an original design, built with the
// same technique as the burro (/prototype/burro) and the iguana (/prototype/iguana).
// ?view=side (profile, facing right) · threequarter (from the front-left, a little above) · front (head-on) · withfox
// (beside the fox) · face (a close three-quarter of the head)
// ?variant=AA (default) | AC — the two kept variants (the user's picks), the real Komodo dragon's shape (A) in its
// colours: AA dusky grey-brown with an ochre speckle, AC the black alebrije with marigold, fuchsia and turquoise bands.
// Also picked in the panel's Variant menu, which swaps the model in place and keeps the pick here.
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look;
// ?flaps=1|0 — the silhouette flaps on/off; ?knobs=relief:0.6,… — look overrides (see withKnobs in paper/stripPaper.ts).
// ?clip=walk (default) | idle | eat | taste — the animation to start with (also picked in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid, for comparison).
// ?freeze=1 holds a clean rest pose for deterministic screenshots; with ?at=<s> it holds the clip at that time instead.
// ?cam=x,y,z and ?target=x,y,z override the view's camera (any angle, for close-ups).
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import type { VARIANTS } from '~/pinata/prototype/komodo/komodo'
import { KomodoStage } from '~/pinata/prototype/komodo/KomodoStage'

export const Route = createFileRoute('/prototype/komodo')({
  validateSearch: z.object({
    view: z.enum(['side', 'threequarter', 'front', 'withfox', 'face']).catch('threequarter'),
    variant: z.enum(['AA', 'AC'] as const satisfies typeof VARIANTS).catch('AA'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'eat', 'taste']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    at: z.coerce.number().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Komodo — prototype' }] }),
  ssr: false,
  component: Komodo,
})

function Komodo() {
  const { view, variant, freeze, paper, flaps, knobs, clip, mesh, at, cam, target } = Route.useSearch()
  const navigate = Route.useNavigate()
  // a variant picked in the panel: into the URL (replacing the entry, the other params kept), the page stays mounted
  const onVariant = (v: typeof variant) => void navigate({ search: (prev) => ({ ...prev, variant: v }), replace: true })
  return (
    <KomodoStage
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
