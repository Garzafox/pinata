// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El zorro: the piñata fox rebuilt on the current pipeline (the redo of the old fox, /prototype/pretztail) as a creature
// of the piñata garden — an original design from photos of the gray fox (zorra gris) and the red fox.
// ?variant=AA (default) | AB | CA | CB — the four kept pairings (the user's picks), a shape then the colours it wears,
// also picked in the animation panel's Variant menu: AA the gray fox, CA the red fox's build in the gray fox's colours,
// AB and CB their kits (cachorros) in pastel peach, each built at its own size.
// ?view=side (profile, facing right) · threequarter (from the front-right, a little above) · front (head-on) · withfox
// (next to the old fox) · family (the adult beside its kit); a kit's views are framed for its size.
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look; ?flaps=1|0 — the silhouette flaps on/off;
// ?knobs=relief:0.6,… — look overrides (see withKnobs in paper/stripPaper.ts).
// ?clip=walk (default, a trot) | idle | eat | pounce — the animation to start with (also picked in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid, for comparison); ?wire=1 shows the triangles.
// ?freeze=1 holds a clean standing pose for deterministic screenshots; with ?at=<s> it holds the clip at that time instead.
// ?cam=x,y,z and ?target=x,y,z override the view's camera (any angle, for close-ups).
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useCallback } from 'react'
import { z } from 'zod'
import type { VARIANTS } from '~/pinata/prototype/zorro/zorro'
import { ZorroStage } from '~/pinata/prototype/zorro/ZorroStage'

export const Route = createFileRoute('/prototype/zorro')({
  validateSearch: z.object({
    variant: z.enum(['AA', 'AB', 'CA', 'CB'] as const satisfies typeof VARIANTS).catch('AA'),
    view: z.enum(['side', 'threequarter', 'front', 'withfox', 'family']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'eat', 'pounce']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    wire: z.coerce.boolean().optional().catch(undefined),
    at: z.coerce.number().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Zorro — prototype' }] }),
  ssr: false,
  component: Zorro,
})

function Zorro() {
  const { variant, view, freeze, paper, flaps, mesh, wire, knobs, clip, at, cam, target } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  // a variant picked in the panel: into the URL (replacing the entry, the other params kept), the page stays mounted
  // and swaps the model in the running canvas
  const onVariant = useCallback((v: typeof variant) => void navigate({ search: (prev) => ({ ...prev, variant: v }), replace: true }), [navigate])
  return (
    <ZorroStage
      variant={variant}
      onVariant={onVariant}
      view={view}
      freeze={freeze ?? false}
      paper={paper}
      flaps={flaps}
      mesh={mesh}
      wire={wire ?? false}
      knobs={knobs}
      clip={clip}
      at={at}
      cam={cam}
      target={target}
    />
  )
}
