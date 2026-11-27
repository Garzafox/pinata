// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// La llama: the classic party piñata as a creature of the piñata garden — an original design, built with the same
// technique as the fox (/prototype/pretztail), the colibrí (/prototype/colibri) and the burro (/prototype/burro).
// ?view=side (profile, facing right) · threequarter (from the front-right, a little above) · front (head-on) · withfox (next to the fox)
//   · face, facefront, ears, feet, top — close-ups (the face from the front-right and head-on, the ears and topknot,
//   the feet, the sarape from above)
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look; ?flaps=1|0 — the silhouette flaps and paper cards on/off;
// ?knobs=relief:0.6,… — look overrides (see withKnobs in paper/stripPaper.ts).
// ?clip=walk (default) | idle | pronk | eat | spit — the animation to start with (also picked in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid, for comparison).
// ?freeze=1 holds a clean standing pose for deterministic screenshots; with ?at=<s> it holds the clip at that time
// (e.g. ?clip=eat&freeze=1&at=2.42&view=mouth: a bite, the mouth open). ?grass=0 hides the eat clip's grass.
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import type { LLAMA_VIEWS } from '~/pinata/prototype/llama/LlamaStage'
import { LlamaStage } from '~/pinata/prototype/llama/LlamaStage'

export const Route = createFileRoute('/prototype/llama')({
  validateSearch: z.object({
    view: z.enum(
      ['side', 'threequarter', 'front', 'withfox', 'face', 'facefront', 'ears', 'feet', 'top', 'mouth', 'mouthfront', 'mouthside'] as const satisfies typeof LLAMA_VIEWS,
    ).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'pronk', 'eat', 'spit']).optional().catch(undefined),
    at: z.coerce.number().optional().catch(undefined),
    grass: z.coerce.number().optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
  }),
  head: () => ({ meta: [{ title: 'Llama — prototype' }] }),
  ssr: false,
  component: Llama,
})

function Llama() {
  const { view, freeze, paper, flaps, mesh, knobs, clip, at, grass } = Route.useSearch()
  return <LlamaStage view={view} freeze={freeze ?? false} paper={paper} flaps={flaps} mesh={mesh} knobs={knobs} clip={clip} at={at} grass={grass !== 0} />
}
