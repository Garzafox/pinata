// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// La paloma: the plaza pigeon of the Macroplaza (a feral rock pigeon) as a piñata garden bird — an original design,
// built with the same technique as the gallina (an SDF body in tile-mosaic paper, a bill that opens as a V, hinged
// wings that open and beat).
// ?variant=AB (default) | BB | CB — the three kept variants (the user's picks: round 1's three shapes, all in B's pastel
// colours — lavender, a mint and pink neck, plum bars), also picked in the panel's Variant menu, which swaps the model
// in place and keeps the pick here: AB 'Real' (the photos' proportions) · BB 'Juguete' (a 1.3× head, a rounder puffier
// body, shorter legs, bigger eyes) · CB 'Fiesta' (A's build with a fuller courtship chest and ruff, a fanned tail, a
// denser paper fringe).
// ?view=side (profile, facing right) · threequarter · front (head-on) · withfox (next to the fox) · low
// ?paper=relief (default) | tiles | strips; ?flaps=1|0; ?knobs=relief:0.6,… (see withKnobs in paper/stripPaper.ts).
// ?clip=walk (default: the head-bob walk) | idle (preen, ruffle) | eat (pecking seed) | flap (wing flapping) | coo (the
// courtship display) — the animation to start with (also picked in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid, for comparison).
// ?cam=x,y,z&target=x,y,z override the view's camera (close-ups from any angle).
// ?freeze=1 holds a clean standing pose for deterministic screenshots; with ?at=<s> it holds the clip at that time instead.
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { z } from 'zod'
import { PalomaStage } from '~/pinata/prototype/paloma/PalomaStage'

export const Route = createFileRoute('/prototype/paloma')({
  validateSearch: z.object({
    variant: z.enum(['AB', 'BB', 'CB']).catch('AB'),
    view: z.enum(['side', 'threequarter', 'front', 'withfox', 'low']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'eat', 'flap', 'coo']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    at: z.coerce.number().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Paloma — prototype' }] }),
  ssr: false,
  component: Paloma,
})

function Paloma() {
  const { variant, view, freeze, paper, flaps, mesh, knobs, clip, at, cam, target } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  // a variant picked in the panel: into the URL (replacing the entry, the other params kept), the page stays mounted
  const onVariant = (v: typeof variant) => void navigate({ search: (prev) => ({ ...prev, variant: v }), replace: true })
  return (
    <PalomaStage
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
