// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// La libélula: a damselfly as a creature of the piñata garden, hovering and darting through the garden air — an
// original design, built with the same technique as the monarca (/prototype/monarca) and the colibrí.
// ?variant=CA (default) | CB | CC — the three kept variants (the user's picks): the damselfly (hammer head, needle
// abdomen, stalked wings folded over the back at rest) in the green darner's green and sky blue (CA), pastel peach,
// lilac and mint (CB), or fiesta, the flame skimmer's orange-red with fuchsia and marigold bands (CC). Also picked in
// the panel's Variant menu, which swaps the model in place and keeps the pick here.
// ?view=side (profile, facing right) · threequarter (from the front-left, a little above) · front (head-on) ·
// withfox (by the fox's head, at its real size)
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look;
// ?flaps=1|0 — the thorax's fuzz on/off; ?knobs=relief:0.6,… — look overrides (see withKnobs in paper/stripPaper.ts).
// ?clip=hover (default: hovers, then darts) | idle | eat (darts at a paper mosquito, the mandibles part and chew) |
// flap (the wings open and beat, fore and hind out of phase) | perch (lands on a paper reed, the obelisk pose).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid, for comparison).
// ?freeze=1 holds a clean hovering pose for deterministic screenshots; with ?clip= it holds that clip's telling moment,
// or ?at=<s>. ?cam=x,y,z&target=x,y,z (or x_y_z): a camera of its own (close-ups from any side).
import { useCallback } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import type { VARIANTS, Variant } from '~/pinata/prototype/libelula/libelula'
import { LibelulaStage } from '~/pinata/prototype/libelula/LibelulaStage'

export const Route = createFileRoute('/prototype/libelula')({
  validateSearch: z.object({
    variant: z.enum(['CA', 'CB', 'CC'] as const satisfies typeof VARIANTS).catch('CA'),
    view: z.enum(['side', 'threequarter', 'front', 'withfox']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['hover', 'idle', 'eat', 'flap', 'perch']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    at: z.coerce.number().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Libélula — prototype' }] }),
  ssr: false,
  component: Libelula,
})

function Libelula() {
  const { variant, view, freeze, paper, flaps, mesh, knobs, clip, at, cam, target } = Route.useSearch()
  const navigate = Route.useNavigate()
  // a variant picked in the panel: into the URL (replacing the entry, the other params kept)
  const onVariant = useCallback((v: Variant) => void navigate({ search: (prev) => ({ ...prev, variant: v }), replace: true }), [navigate])
  return (
    <LibelulaStage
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
