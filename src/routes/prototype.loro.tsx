// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El loro as a guacamaya de fiesta: an alebrije scarlet macaw in red, yellow and blue (a long pointed streamer tail,
// long wings, a bare white face patch) on the red-crowned amazon's build, a piñata garden bird — an original design,
// built with the same technique (an SDF body in tile-mosaic paper, a hooked bill whose lower mandible drops open,
// hinged wings).
// ?view=side (profile, facing right) · threequarter · front (head-on) · withfox (next to the fox) · low · face (the head close)
// ?paper=relief (default) | tiles | strips; ?flaps=1|0; ?knobs=relief:0.6,… (see withKnobs in paper/stripPaper.ts).
// ?clip=walk (default: the pigeon-toed waddle) | idle | eat (a fruit held in its foot) | flap (wing flapping) | dance
// (the squawking dance) — the animation to start with (also picked in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid, for comparison).
// ?freeze=1 holds a clean standing pose for deterministic screenshots; with ?at=<s> it holds the clip at that time instead.
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { LoroStage } from '~/pinata/prototype/loro/LoroStage'

export const Route = createFileRoute('/prototype/loro')({
  validateSearch: z.object({
    view: z.enum(['side', 'threequarter', 'front', 'withfox', 'low', 'face']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'eat', 'flap', 'dance']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    at: z.coerce.number().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Loro — prototype' }] }),
  ssr: false,
  component: Loro,
})

function Loro() {
  const { view, freeze, paper, flaps, mesh, knobs, clip, at } = Route.useSearch()
  return <LoroStage view={view} freeze={freeze ?? false} paper={paper} flaps={flaps} mesh={mesh} knobs={knobs} clip={clip} at={at} />
}
