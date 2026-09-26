// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El jaguar: a powerful low-slung piñata jaguar for the piñata garden — an original design, built with the same technique as
// the fox (/prototype/pretztail), the colibrí (/prototype/colibri) and the burro (/prototype/burro). Prowling on the spot, calm-faced; its Attack clip bares a snarl.
// ?view=side (profile, facing right) · threequarter (from the front-right, a little above) · front (head-on) · withfox (next to the fox)
//   · attack (three-quarter, the attack's snarl: frozen at its peak with ?freeze=1) · attackside (the same in profile)
//   · eat (a bite of the meal on the ground, frozen with ?freeze=1) · rear (from behind the left haunch) · top (from above)
// ?clip=walk (default) | idle | attack | eat — the animation to start with (also picked in the panel).
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look; ?flaps=1|0 — the silhouette flaps on/off;
// ?knobs=relief:0.6,… — look overrides (see withKnobs in paper/stripPaper.ts).
// ?mesh=simple (default: the thinned meshes) | full (the mesher's whole grids, for comparison).
// ?freeze=1 holds a clean standing pose for deterministic screenshots; ?panel=0 hides the animation panel.
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { JaguarStage } from '~/pinata/prototype/jaguar/JaguarStage'

export const Route = createFileRoute('/prototype/jaguar')({
  validateSearch: z.object({
    view: z.enum(['side', 'threequarter', 'front', 'withfox', 'attack', 'attackside', 'eat', 'rear', 'top']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'attack', 'eat']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    panel: z.coerce.number().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Jaguar — prototype' }] }),
  ssr: false,
  component: Jaguar,
})

function Jaguar() {
  const { view, freeze, paper, flaps, knobs, clip, mesh, panel } = Route.useSearch()
  return <JaguarStage view={view} freeze={freeze ?? false} paper={paper} flaps={flaps} knobs={knobs} clip={clip} mesh={mesh} showPanel={panel !== 0} />
}
