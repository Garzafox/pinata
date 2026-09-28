// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El elefante: an elephant as the biggest creature of the piñata garden — an original design, built with the same
// technique as the fox (/prototype/pretztail), the vaca and the oso. Walking on the spot.
// ?variant=A (default) | B | C — the three shapes, also picked in the animation panel's Variant menu, which swaps the
// model in place and keeps the pick here: A 'Sabana' (the African savanna elephant) · B 'Elefantito' (a toy calf) ·
// C 'Asiático de fiesta' (the Asian elephant as a festival alebrije). ?palette=A|B|C — the colours, an optional
// override (default: the variant's own).
// ?view=side (profile, facing right) · threequarter (from the front-right, a little above) · front (head-on) · withfox (next to the fox)
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look; ?flaps=1|0 — the silhouette flaps on/off;
// ?knobs=relief:0.6,… — look overrides (see withKnobs in paper/stripPaper.ts).
// ?clip=walk (default) | idle | eat | trumpet — the animation to start with (also picked in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid, for comparison).
// ?freeze=1 holds a clean standing pose for deterministic screenshots; with ?at=<s> it holds the clip at that time instead.
// ?cam=x,y,z and ?target=x,y,z override the view's camera (any angle, for close-ups).
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { z } from 'zod'
import { ElefanteStage } from '~/pinata/prototype/elefante/ElefanteStage'

export const Route = createFileRoute('/prototype/elefante')({
  validateSearch: z.object({
    variant: z.enum(['A', 'B', 'C']).catch('A'),
    palette: z.enum(['A', 'B', 'C']).optional().catch(undefined),
    view: z.enum(['side', 'threequarter', 'front', 'withfox']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'eat', 'trumpet']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    at: z.coerce.number().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Elefante — prototype' }] }),
  ssr: false,
  component: Elefante,
})

function Elefante() {
  const { variant, palette, view, freeze, paper, flaps, mesh, knobs, clip, at, cam, target } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  // a variant picked in the panel: into the URL (replacing the entry, the other params kept), the page stays mounted
  const onVariant = (v: typeof variant) => void navigate({ search: (prev) => ({ ...prev, variant: v }), replace: true })
  return (
    <ElefanteStage
      view={view}
      variant={variant}
      onVariant={onVariant}
      palette={palette}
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
