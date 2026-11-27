// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El quetzal: the resplendent quetzal of the cloud forests of Chiapas and Guatemala (Pharomachrus mocinno) as a piñata
// garden bird — an original design, built with the same technique as the cardenal and the gallo (an SDF body in
// tile-mosaic paper, a helmet crest on its own bone, a bill that opens as a V, hinged wings that open and beat, and two
// long streamers on bone chains that sway and ripple).
// One bird: the real male (round, upright, the helmet crest, streamers about twice the body) in his real emerald and
// crimson — the user's pick of pass 1's three shapes and three palettes.
// ?view=side (profile, facing right) · threequarter · front (head-on) · withfox (next to the fox) · low
// ?paper=relief (default) | tiles | strips; ?flaps=1|0; ?knobs=relief:0.6,… (see withKnobs in paper/stripPaper.ts).
// ?clip=walk (default: two-footed hops) | idle (comb, head turns, streamers sway) | eat (plucks and swallows a paper
// aguacatillo off a branch) | flap (wing flapping) | display (the display flight: a fluttering rise, the streamers rippling) — the
// animation to start with (also picked in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid, for comparison).
// ?cam=x,y,z&target=x,y,z override the view's camera (close-ups from any angle).
// ?freeze=1 holds a clean standing pose for deterministic screenshots; with ?at=<s> it holds the clip at that time instead.
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { QuetzalStage } from '~/pinata/prototype/quetzal/QuetzalStage'

export const Route = createFileRoute('/prototype/quetzal')({
  validateSearch: z.object({
    view: z.enum(['side', 'threequarter', 'front', 'withfox', 'low']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'eat', 'flap', 'display']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    at: z.coerce.number().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Quetzal — prototype' }] }),
  ssr: false,
  component: Quetzal,
})

function Quetzal() {
  const { view, freeze, paper, flaps, mesh, knobs, clip, at, cam, target } = Route.useSearch()
  return (
    <QuetzalStage
      view={view}
      freeze={freeze ?? false}
      paper={paper}
      flaps={flaps}
      mesh={mesh}
      knobs={knobs}
      clip={clip}
      at={at}
      cam={v3(cam)}
      target={v3(target)}
    />
  )
}

/** "x,y,z" (or "x_y_z", for the shoot script's comma-separated params) → a point (or undefined) */
function v3(s: string | undefined): [number, number, number] | undefined {
  const n = s?.split(/[,_]/).map(Number)
  return n && n.length === 3 && n.every(Number.isFinite) ? [n[0]!, n[1]!, n[2]!] : undefined
}
