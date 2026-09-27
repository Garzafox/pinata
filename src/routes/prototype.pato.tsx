// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El pato: a mallard drake as a creature of the piñata garden — an original design, built with the same technique as
// the gallo (/prototype/gallo) and the tecolote (/prototype/tecolote). Waddling on the spot.
// The toy take ('Patito juguete'): a big round head, a short wide bill, the legs under the middle of the body.
// ?view=side (profile, facing right) · threequarter (from the front-right, a little above) · front (head-on) ·
// withfox (next to the fox)
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look;
// ?flaps=1|0 — the silhouette flaps on/off; ?knobs=relief:0.6,… — look overrides (see withKnobs in paper/stripPaper.ts).
// ?clip=walk (default: the waddle) | idle | eat (dabbling in a tuft of grass, the bill chattering) | quack | flap (the
// wing-flap display) — the animation to start with (also picked in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid, for comparison); ?wire=1 turns the panel's
// "Mesh only" on (the triangles, white on black).
// ?freeze=1 holds a clean standing pose for deterministic screenshots; with ?at=<s> it holds the clip at that time instead.
// ?cam=x,y,z&target=x,y,z (or x_y_z): a camera of its own (close-ups from any side, e.g. low in front into the bill).
import { useMemo } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { PatoStage } from '~/pinata/prototype/pato/PatoStage'

export const Route = createFileRoute('/prototype/pato')({
  validateSearch: z.object({
    view: z.enum(['side', 'threequarter', 'front', 'withfox']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'eat', 'quack', 'flap']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    wire: z.coerce.boolean().optional().catch(undefined),
    at: z.coerce.number().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Pato — prototype' }] }),
  ssr: false,
  component: Pato,
})

function Pato() {
  const { view, freeze, paper, flaps, mesh, wire, knobs, clip, at, cam, target } = Route.useSearch()
  const camAt = useMemo(() => vec3(cam), [cam])
  const targetAt = useMemo(() => vec3(target), [target])
  return (
    <PatoStage
      view={view}
      freeze={freeze ?? false}
      paper={paper}
      flaps={flaps}
      mesh={mesh}
      wire={wire ?? false}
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
