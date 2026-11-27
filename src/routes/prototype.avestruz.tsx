// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El avestruz: a common ostrich male as a creature of the piñata garden, the tallest bird in it — an original design,
// built with the same technique as the gallo (/prototype/gallo) and the pato (/prototype/pato): 'Avestruz de plumas' in
// the 'Masai' colours, the user's pick.
// ?view=side (profile, facing right) · threequarter (from the front-right, a little above) · front (head-on) ·
// withfox (next to the fox, at the same depth)
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look;
// ?flaps=1|0 — the silhouette flaps on/off; ?knobs=relief:0.6,… — look overrides (see withKnobs in paper/stripPaper.ts).
// ?clip=walk (default) | idle | eat (pecking the ground) | flap (the wing display) | run — the animation to start with
// (also picked in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid, for comparison); ?wire=1 turns the panel's
// "Mesh only" on (the triangles, white on black).
// ?freeze=1 holds a clean standing pose for deterministic screenshots; with ?at=<s> it holds the clip at that time instead.
// ?cam=x,y,z&target=x,y,z (or x_y_z): a camera of its own (close-ups from any side).
import { useMemo } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { AvestruzStage } from '~/pinata/prototype/avestruz/AvestruzStage'

export const Route = createFileRoute('/prototype/avestruz')({
  validateSearch: z.object({
    view: z.enum(['side', 'threequarter', 'front', 'withfox']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'eat', 'flap', 'run']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    wire: z.coerce.boolean().optional().catch(undefined),
    at: z.coerce.number().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Avestruz — prototype' }] }),
  ssr: false,
  component: Avestruz,
})

function Avestruz() {
  const { view, freeze, paper, flaps, mesh, wire, knobs, clip, at, cam, target } = Route.useSearch()
  const camAt = useMemo(() => vec3(cam), [cam])
  const targetAt = useMemo(() => vec3(target), [target])
  return (
    <AvestruzStage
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
