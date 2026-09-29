// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// The piñata colibrí (hummingbird): an original design in the Viva Piñata paper style, built with the same
// technique as the fox study (/prototype/pretztail). Hovering, wings beating in a figure eight.
// ?view=side (profile, facing right) · threequarter (3/4, facing left) · front (head-on) · withfox (next to the fox)
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look; ?flaps=1|0 — the silhouette flaps on/off (default: tiles only);
// ?knobs=stripTile:0.25,alpha:cutout,… — strip look overrides (see withKnobs in paper/stripPaper.ts).
// ?clip=hover (default) | fly | perch | eat — the animation to start with (also picked in the panel); eat sips a flower.
// ?mesh=simple (default: the thinned body and wings) | full (the mesher's whole grid, for comparison).
// ?freeze=1 holds a fixed mid-stroke pose (wings raised and spread) for deterministic screenshots; ?at=4.2 holds the
// clip at that time (s), for motion frames (panel hidden).
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { ColibriStage } from '~/pinata/prototype/colibri/ColibriStage'

export const Route = createFileRoute('/prototype/colibri')({
  validateSearch: z.object({
    view: z.enum(['side', 'threequarter', 'front', 'withfox']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['hover', 'fly', 'perch', 'eat']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    at: z.coerce.number().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Colibrí — prototype' }] }),
  ssr: false,
  component: Colibri,
})

function Colibri() {
  const { view, freeze, paper, flaps, mesh, knobs, clip, at } = Route.useSearch()
  return <ColibriStage view={view} freeze={freeze ?? false} paper={paper} flaps={flaps} mesh={mesh} knobs={knobs} clip={clip} at={at} />
}
