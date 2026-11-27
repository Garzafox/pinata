// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// La garza: a great blue heron (the garza morena) as a creature of the piñata garden, the patient fisher of the pond —
// an original design, built with the same technique as the pato (/prototype/pato) and the gallo (/prototype/gallo).
// ?variant=CC (default) | CA | CB — the three kept variants (the user's picks from round 1's mix sheet), one shape
// (tall and elegant: a long S-neck, a double nape plume, a full bib, 9 lacy aigrettes) in three palettes, also picked
// in the animation panel's Variant menu, which swaps the model in place and keeps the pick here: CA 'Garza morena'
// (the great blue heron's slate, rust and black) · CB 'Garza blanca' (the egret's white, on a tinted sky) · CC 'Garza
// de fiesta' (an alebrije: cobalt, turquoise, marigold and fuchsia, the plumes' tips banded).
// ?view=side (profile, facing right) · threequarter (from the front-right, a little above) · front (head-on) ·
// withfox (next to the fox)
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look;
// ?flaps=1|0 — the silhouette flaps on/off; ?knobs=relief:0.6,… — look overrides (see withKnobs in paper/stripPaper.ts).
// ?clip=walk (default: the slow high-stepping wade) | idle (hunch and stretch) | eat (strikes a fish and swallows it) |
// flap (the wings open and beat) | acecho (the stalk and strike) — the animation to start with (also in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid, for comparison).
// ?freeze=1 holds a clean standing pose for deterministic screenshots; with ?at=<s> it holds the clip at that time instead.
// ?cam=x,y,z&target=x,y,z (or x_y_z): a camera of its own (close-ups from any side).
import { useMemo } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { z } from 'zod'
import { GarzaStage } from '~/pinata/prototype/garza/GarzaStage'

export const Route = createFileRoute('/prototype/garza')({
  validateSearch: z.object({
    variant: z.enum(['CA', 'CB', 'CC']).catch('CC'),
    view: z.enum(['side', 'threequarter', 'front', 'withfox']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'eat', 'flap', 'acecho']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    at: z.coerce.number().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Garza — prototype' }] }),
  ssr: false,
  component: Garza,
})

function Garza() {
  const { variant, view, freeze, paper, flaps, mesh, knobs, clip, at, cam, target } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  // a variant picked in the panel: into the URL (replacing the entry, the other params kept), the page stays mounted
  const onVariant = (v: typeof variant) => void navigate({ search: (prev) => ({ ...prev, variant: v }), replace: true })
  const camAt = useMemo(() => vec3(cam), [cam])
  const targetAt = useMemo(() => vec3(target), [target])
  return (
    <GarzaStage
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
