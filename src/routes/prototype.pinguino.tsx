// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El pingüino: a Humboldt penguin for the piñata garden — an original design, built with the same technique as the
// other animals (an SDF body in tile-mosaic paper, a bill that opens as a V, flippers on hinges).
// King-penguin tall, in the Humboldt's black and white with the breast band, the C-stripe and pink face skin.
// ?view=side (profile, facing right) · threequarter · front (head-on) · withfox (next to the fox)
// ?paper=relief (default) | tiles | strips; ?flaps=1|0; ?knobs=relief:0.6,… (see withKnobs in paper/stripPaper.ts).
// ?clip=walk (default: the waddle) | idle | eat (swallows a paper fish) | flap (flippers and bray) | slide (belly
// slide) — the animation to start with (also picked in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid, for comparison).
// ?freeze=1 holds a clean standing pose for deterministic screenshots; with ?at=<s> it holds the clip at that time instead.
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { PinguinoStage } from '~/pinata/prototype/pinguino/PinguinoStage'

export const Route = createFileRoute('/prototype/pinguino')({
  validateSearch: z.object({
    view: z.enum(['side', 'threequarter', 'front', 'withfox']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'eat', 'flap', 'slide']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    at: z.coerce.number().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Pingüino — prototype' }] }),
  ssr: false,
  component: Pinguino,
})

function Pinguino() {
  const { view, freeze, paper, flaps, mesh, knobs, clip, at } = Route.useSearch()
  return <PinguinoStage view={view} freeze={freeze ?? false} paper={paper} flaps={flaps} mesh={mesh} knobs={knobs} clip={clip} at={at} />
}
