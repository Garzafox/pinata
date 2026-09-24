// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// Pretztail (the piñata fox) rebuilt procedurally from three reference images, one route per camera:
// ?view=side (running, side-on) · threequarter (standing, 3/4 from the front-right) · fringe (flying, paper strips).
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look; ?flaps=1|0 — the old fringe strips on/off (default: tiles only);
// ?knobs=stripTile:0.25,alpha:cutout,… — strip look overrides (see withKnobs in paper/stripPaper.ts).
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { PretztailStage } from '~/pinata/prototype/pretztail/PretztailStage'

export const Route = createFileRoute('/prototype/pretztail')({
  validateSearch: z.object({
    view: z.enum(['side', 'threequarter', 'fringe']).catch('threequarter'),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Pretztail — prototype' }] }),
  ssr: false,
  component: Pretztail,
})

function Pretztail() {
  const { view, paper, flaps, knobs } = Route.useSearch()
  return <PretztailStage view={view} paper={paper} flaps={flaps} knobs={knobs} />
}
