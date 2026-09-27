// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El gallo: a proud garden rooster (red-junglefowl colouring, lotería's El Gallo) as a creature of the piñata garden —
// an original design, built with the same technique as the fox (/prototype/pretztail) and the colibrí
// (/prototype/colibri). The first biped: strutting on the spot with a head bob.
// ?view=side (profile, facing right) · threequarter (from the front-right, a little above) · front (head-on) ·
// back (the tail's fan from behind) · withfox (next to the fox) · low (low in front, into the pecking beak)
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look; ?flaps=1|0 — the silhouette flaps on/off;
// ?knobs=relief:0.6,… — look overrides (see withKnobs in paper/stripPaper.ts).
// ?clip=walk (default: the strut) | idle | eat (the peck) | crow | flap (wing flapping) | fight (with a rival cock) — the
// animation to start with (also picked in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid, for comparison).
// ?freeze=1 holds a clean standing pose for deterministic screenshots; with ?at=<s> it holds the clip at that time instead.
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { GalloStage } from '~/pinata/prototype/gallo/GalloStage'

export const Route = createFileRoute('/prototype/gallo')({
  validateSearch: z.object({
    view: z.enum(['side', 'threequarter', 'front', 'back', 'withfox', 'low']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'eat', 'crow', 'flap', 'fight']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    at: z.coerce.number().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Gallo — prototype' }] }),
  ssr: false,
  component: Gallo,
})

function Gallo() {
  const { view, freeze, paper, flaps, mesh, knobs, clip, at } = Route.useSearch()
  return <GalloStage view={view} freeze={freeze ?? false} paper={paper} flaps={flaps} mesh={mesh} knobs={knobs} clip={clip} at={at} />
}
