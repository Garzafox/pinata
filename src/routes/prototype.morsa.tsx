// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// La morsa: a Pacific walrus hauled out on the garden lawn as a piñata — an original design, built with the same
// technique as the fox (/prototype/pretztail), the hipopótamo and the rinoceronte. Galumphing on the spot.
// ?variant=CA (default) | CB | CC — the kept variants (the user's picks): shape C, the bellowing bull sitting tall, in
// colours A cinnamon-pink · B pastel peach with lilac flippers · C a fiesta cobalt with marigold, fuchsia and
// turquoise rolls. Also picked in the panel's Variant menu, which swaps the model in place and keeps the pick here.
// ?view=side (profile, facing right) · threequarter (from the front-right, a little above) · front (head-on) · withfox
// (next to the fox).
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look; ?flaps=1|0 — the silhouette flaps on/off;
// ?knobs=relief:0.6,… — look overrides (see withKnobs in paper/stripPaper.ts).
// ?clip=walk (default, the galumph) | idle | eat | bellow — the animation to start with (also picked in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid, for comparison).
// ?freeze=1 holds a clean resting pose for deterministic screenshots; with ?at=<s> it holds the clip at that time instead.
// ?cam=x,y,z and ?target=x,y,z override the view's camera (any angle, for close-ups).
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useCallback } from 'react'
import { z } from 'zod'
import type { VARIANTS } from '~/pinata/prototype/morsa/morsa'
import { MorsaStage } from '~/pinata/prototype/morsa/MorsaStage'

export const Route = createFileRoute('/prototype/morsa')({
  validateSearch: z.object({
    variant: z.enum(['CA', 'CB', 'CC'] as const satisfies typeof VARIANTS).catch('CA'),
    view: z.enum(['side', 'threequarter', 'front', 'withfox']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'eat', 'bellow']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    at: z.coerce.number().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Morsa — prototype' }] }),
  ssr: false,
  component: Morsa,
})

function Morsa() {
  const { variant, view, freeze, paper, flaps, mesh, knobs, clip, at, cam, target } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  // a variant picked in the panel: into the URL (replacing the entry, the other params kept), the page stays mounted
  // and swaps the model in the running canvas
  const onVariant = useCallback((v: typeof variant) => void navigate({ search: (prev) => ({ ...prev, variant: v }), replace: true }), [navigate])
  return (
    <MorsaStage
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
