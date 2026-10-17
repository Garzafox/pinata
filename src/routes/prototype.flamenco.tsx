// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El flamenco: an American flamingo (the flamenco of Yucatán's Ría Celestún and Río Lagartos) as a creature of the
// piñata garden, the pink stilt-walker of the pond — an original design, built with the same technique as the garza
// (/prototype/garza), its tall long-necked sibling.
// ?variant=CC (default) | AC | BC — the three kept variants (the user's picks), a shape then the colours it wears, all in
// the fuchsia and tangerine alebrije with turquoise and marigold neck rings and dots: CC 'Flamenco de fiesta' (a longer,
// swooping neck and crepe streamers) · AC 'Flamenco real' (the photos' proportions) · BC 'Flamenco juguete' (a
// lawn-flamingo toy: rounder, a thicker neck, a bigger head and eyes, a chunky bill). Also picked in the panel's Variant
// menu, which swaps the model in place and keeps the pick here.
// ?view=side (profile, facing right) · threequarter (from the front-right, a little above) · front (head-on) ·
// withfox (next to the fox)
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look;
// ?flaps=1|0 — the silhouette flaps on/off; ?knobs=relief:0.6,… — look overrides (see withKnobs in paper/stripPaper.ts).
// ?clip=walk (default: the high-stepping stride) | idle (on one leg, the head tucked on the back) | eat (upside-down
// filter-feeding, the bill open, sweeping side to side) | flap (the wings open and beat) | marcha (the head-flagging
// display with a wing salute) — the animation to start with (also in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid, for comparison).
// ?freeze=1 holds a clean standing pose for deterministic screenshots; with ?at=<s> it holds the clip at that time instead.
// ?cam=x,y,z&target=x,y,z (or x_y_z): a camera of its own (close-ups from any side).
import { useMemo } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import type { VARIANTS } from '~/pinata/prototype/flamenco/flamenco'
import { FlamencoStage } from '~/pinata/prototype/flamenco/FlamencoStage'

export const Route = createFileRoute('/prototype/flamenco')({
  validateSearch: z.object({
    variant: z.enum(['CC', 'AC', 'BC'] as const satisfies typeof VARIANTS).catch('CC'),
    view: z.enum(['side', 'threequarter', 'front', 'withfox']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'eat', 'flap', 'marcha']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    at: z.coerce.number().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Flamenco — prototype' }] }),
  ssr: false,
  component: Flamenco,
})

function Flamenco() {
  const { variant, view, freeze, paper, flaps, mesh, knobs, clip, at, cam, target } = Route.useSearch()
  const camAt = useMemo(() => vec3(cam), [cam])
  const targetAt = useMemo(() => vec3(target), [target])
  const navigate = Route.useNavigate()
  // a variant picked in the panel: into the URL (replacing the entry, the other params kept), the page stays mounted
  const onVariant = (v: typeof variant) => void navigate({ search: (prev) => ({ ...prev, variant: v }), replace: true })
  return (
    <FlamencoStage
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
      cam={camAt}
      target={targetAt}
    />
  )
}

/** "x,y,z" (or "x_y_z") → a point, or undefined */
function vec3(s: string | undefined): [number, number, number] | undefined {
  const v = s?.split(/[ ,_]/).map(Number)
  return v && v.length === 3 && v.every(Number.isFinite) ? [v[0]!, v[1]!, v[2]!] : undefined
}
