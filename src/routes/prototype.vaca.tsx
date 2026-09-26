// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// La vaca: a gentle dairy-cow piñata (cream paper, chocolate patches, a pink muzzle, a collar and a cencerro) as a
// creature of the piñata garden — an original design, built with the same technique as the fox (/prototype/pretztail)
// and the colibrí (/prototype/colibri). Walking on the spot.
// ?view=side (profile, facing right) · threequarter (from the front-right, a little above) · front (head-on) · back
// (from behind: rump, tail, udder) · withfox (next to the fox)
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look; ?flaps=1|0 — the silhouette flaps and paper cards on/off;
// ?knobs=relief:0.6,… — look overrides (see withKnobs in paper/stripPaper.ts).
// ?clip=walk (default) | idle | eat | moo — the animation to start with (also picked in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid, for comparison); ?wire=1 shows the triangles.
// ?panel=0 hides the animation panel (for walk strips of the live animation).
// ?variant=A (default) | B | C — PROTOTYPE v3: three head-and-neck answers (A hung head, B toy head with a collar ruff,
// C proud head with a blaze), flipped with the floating bar at the bottom or ←/→.
// ?freeze=1 holds a clean standing pose for deterministic screenshots; with ?at=<s> it holds the clip at that time instead.
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { VacaStage } from '~/pinata/prototype/vaca/VacaStage'

export const Route = createFileRoute('/prototype/vaca')({
  validateSearch: z.object({
    variant: z.enum(['A', 'B', 'C']).catch('A'),
    view: z.enum(['side', 'threequarter', 'front', 'back', 'withfox']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'eat', 'moo']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    wire: z.coerce.boolean().optional().catch(undefined),
    at: z.coerce.number().optional().catch(undefined),
    panel: z.coerce.number().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Vaca — prototype' }] }),
  ssr: false,
  component: Vaca,
})

function Vaca() {
  const { variant, view, freeze, paper, flaps, mesh, wire, knobs, clip, at, panel } = Route.useSearch()
  return <VacaStage variant={variant} view={view} freeze={freeze ?? false} paper={paper} flaps={flaps} mesh={mesh} wire={wire ?? false} knobs={knobs} clip={clip} at={at} panel={panel !== 0} />
}
