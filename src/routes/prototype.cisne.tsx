// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El cisne: a swan as a creature of the piñata garden, the proud glider of the pond — an original design, built with the
// same technique as the pato (/prototype/pato) and the garza (/prototype/garza).
// ?variant=BA (default) | BB | BC — the kept variants (the user's picks): the black swan's slim build with its curly
// coverts and the neck in a clear S, then the colours it wears: A white (orange bill, black lore and legs), B pearl pink
// and lavender (peach bill, plum lore), C the black swan's charcoal (red bill with a white tip, red eye, white flight
// feathers). Also picked in the panel's Variant menu, which swaps the model in place and keeps the pick here.
// ?view=side (profile, facing right) · threequarter (from the front-right, a little above) · front (head-on) ·
// withfox (next to the fox)
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look;
// ?flaps=1|0 — the silhouette flaps on/off; ?knobs=relief:0.6,… — look overrides (see withKnobs in paper/stripPaper.ts).
// ?clip=walk (default: the waddle) | swim (the glide, the feet paddling) | idle (preening, neck curls) | eat (dabbles a
// paper weed, the bill opening) | flap (the wings open and beat) | busk (the wings arched over the back) — the animation
// to start with (also in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid, for comparison).
// ?freeze=1 holds a clean standing pose for deterministic screenshots; with ?at=<s> it holds the clip at that time instead.
// ?cam=x,y,z&target=x,y,z (or x_y_z): a camera of its own (close-ups from any side).
import { useMemo } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import type { VARIANTS } from '~/pinata/prototype/cisne/cisne'
import { CisneStage } from '~/pinata/prototype/cisne/CisneStage'

export const Route = createFileRoute('/prototype/cisne')({
  validateSearch: z.object({
    variant: z.enum(['BA', 'BB', 'BC'] as const satisfies typeof VARIANTS).catch('BA'),
    view: z.enum(['side', 'threequarter', 'front', 'withfox']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'swim', 'idle', 'eat', 'flap', 'busk']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    at: z.coerce.number().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Cisne — prototype' }] }),
  ssr: false,
  component: Cisne,
})

function Cisne() {
  const { variant, view, freeze, paper, flaps, mesh, knobs, clip, at, cam, target } = Route.useSearch()
  const navigate = Route.useNavigate()
  // a variant picked in the panel: into the URL (replacing the entry, the other params kept), the page stays mounted
  const onVariant = (v: typeof variant) => void navigate({ search: (prev) => ({ ...prev, variant: v }), replace: true })
  const camAt = useMemo(() => vec3(cam), [cam])
  const targetAt = useMemo(() => vec3(target), [target])
  return (
    <CisneStage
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
