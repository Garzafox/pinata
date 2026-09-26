// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El tecolote: a great horned owl (the tecolote cornudo) as a creature of the piñata garden — an original design, built
// with the same technique as the gallo (/prototype/gallo) and the burro (/prototype/burro). Waddling on the spot.
// ?view=side (profile, facing right) · threequarter (from the front-right, a little above) · front (head-on) ·
// withfox (next to the fox)
// ?disc=cream (default: a pale ivory) | marigold (a bright cempasúchil orange) | cinnamon (a warm tawny) | pink (a soft
// piñata pink) — the facial disc's colour.
// ?scheme=cobalto (default: a cobalt alebrije on warm yellow) | rosa (a hot-pink piñata) | naranja (cempasúchil orange) |
// cacao (the first, brown) — the colours over the same painted pattern.
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look;
// ?flaps=1|0 — the silhouette flaps on/off; ?knobs=relief:0.6,… — look overrides (see withKnobs in paper/stripPaper.ts).
// ?clip=walk (default: the waddle) | idle (the head swivel) | eat (a paper grasshopper on a tuft) | hoot | fly (lift off, a circle, the
// landing) — the animation to start with
// (also picked in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid, for comparison).
// ?freeze=1 holds a clean standing pose for deterministic screenshots; with ?at=<s> it holds the clip at that time instead.
// ?cam=x,y,z&target=x,y,z (or x_y_z): a camera of its own (close-ups from any side).
import { useMemo } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { TecoloteStage } from '~/pinata/prototype/tecolote/TecoloteStage'

export const Route = createFileRoute('/prototype/tecolote')({
  validateSearch: z.object({
    view: z.enum(['side', 'threequarter', 'front', 'withfox']).catch('threequarter'),
    disc: z.enum(['marigold', 'cinnamon', 'cream', 'pink']).catch('cream'),
    scheme: z.enum(['cobalto', 'rosa', 'naranja', 'cacao']).catch('cobalto'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'eat', 'hoot', 'fly']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    at: z.coerce.number().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Tecolote — prototype' }] }),
  ssr: false,
  component: Tecolote,
})

function Tecolote() {
  const { view, disc, scheme, freeze, paper, flaps, mesh, knobs, clip, at, cam, target } = Route.useSearch()
  const camAt = useMemo(() => vec3(cam), [cam])
  const targetAt = useMemo(() => vec3(target), [target])
  return (
    <TecoloteStage
      view={view}
      disc={disc}
      scheme={scheme}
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
