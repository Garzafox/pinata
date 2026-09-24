// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El ajolote: the Mexican axolotl as a creature of the piñata garden — an original design, built with the same
// technique as the fox (/prototype/pretztail), the colibrí (/prototype/colibri) and the burro (/prototype/burro).
// Walking on the spot.
// ?view=side (profile, facing right) · threequarter (from the front-left, a little above) · front (head-on) · top (from
// above, a little in front) · withfox (next to the fox)
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look; ?flaps=1|0 — the silhouette flaps and paper cards on/off;
// ?knobs=relief:0.6,… — look overrides (see withKnobs in paper/stripPaper.ts).
// ?freeze=1 holds a still pose (a slight S through the body) for deterministic screenshots.
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { AjoloteStage } from '~/pinata/prototype/ajolote/AjoloteStage'

export const Route = createFileRoute('/prototype/ajolote')({
  validateSearch: z.object({
    view: z.enum(['side', 'threequarter', 'front', 'top', 'withfox']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Ajolote — prototype' }] }),
  ssr: false,
  component: Ajolote,
})

function Ajolote() {
  const { view, freeze, paper, flaps, knobs } = Route.useSearch()
  return <AjoloteStage view={view} freeze={freeze ?? false} paper={paper} flaps={flaps} knobs={knobs} />
}
