// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// La llama: the classic party piñata as a creature of the piñata garden — an original design, built with the same
// technique as the fox (/prototype/pretztail), the colibrí (/prototype/colibri) and the burro (/prototype/burro).
// ?view=side (profile, facing right) · threequarter (from the front-right, a little above) · front (head-on) · withfox (next to the fox)
//   · face, facefront, ears, feet, top — close-ups (the face from the front-right and head-on, the ears and topknot,
//   the feet, the sarape from above)
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look; ?flaps=1|0 — the silhouette flaps and paper cards on/off;
// ?knobs=relief:0.6,… — look overrides (see withKnobs in paper/stripPaper.ts).
// ?clip=walk (default) | idle | pronk — the animation to start with (also picked in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid, for comparison).
// ?variant=A|C2|C3|C4 — PROTOTYPE: how high the head sits and how long its snout is (see HEADS in llama.ts; ← / → or the bar).
// ?freeze=1 holds a clean standing pose for deterministic screenshots.
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { LLAMA_VIEWS, LlamaStage } from '~/pinata/prototype/llama/LlamaStage'

export const Route = createFileRoute('/prototype/llama')({
  validateSearch: z.object({
    view: z.enum(LLAMA_VIEWS).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'pronk']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    variant: z.enum(['A', 'C2', 'C3', 'C4']).optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Llama — prototype' }] }),
  ssr: false,
  component: Llama,
})

function Llama() {
  const { view, freeze, paper, flaps, mesh, knobs, clip, variant } = Route.useSearch()
  return <LlamaStage view={view} freeze={freeze ?? false} paper={paper} flaps={flaps} mesh={mesh} knobs={knobs} clip={clip} variant={variant} />
}
