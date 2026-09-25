// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El jaguar: a stocky young piñata jaguar for the piñata garden — an original design, built with the same technique as
// the fox (/prototype/pretztail), the colibrí (/prototype/colibri) and the burro (/prototype/burro). Prowling on the spot.
// ?view=side (profile, facing right) · threequarter (from the front-right, a little above) · front (head-on) · withfox (next to the fox)
//   · rear (from behind the left haunch) · top (from above)
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look; ?flaps=1|0 — the silhouette flaps on/off;
// ?knobs=relief:0.6,… — look overrides (see withKnobs in paper/stripPaper.ts).
// ?freeze=1 holds a clean standing pose for deterministic screenshots; ?panel=0 hides the animation panel.
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { JaguarStage } from '~/pinata/prototype/jaguar/JaguarStage'

export const Route = createFileRoute('/prototype/jaguar')({
  validateSearch: z.object({
    view: z.enum(['side', 'threequarter', 'front', 'withfox', 'rear', 'top']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    panel: z.coerce.number().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Jaguar — prototype' }] }),
  ssr: false,
  component: Jaguar,
})

function Jaguar() {
  const { view, freeze, paper, flaps, knobs, panel } = Route.useSearch()
  return <JaguarStage view={view} freeze={freeze ?? false} paper={paper} flaps={flaps} knobs={knobs} showPanel={panel !== 0} />
}
