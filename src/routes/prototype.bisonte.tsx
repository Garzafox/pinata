// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El bisonte: the American plains bison of northern Mexico's grasslands (the Janos herd in Chihuahua) as a creature of
// the piñata garden — an original design, built with the same technique as the fox (/prototype/pretztail), the cabra
// and the burro.
// Two shapes in three colourings, all six pairings kept as permanent options:
// ?variant=A (Llanero: the real plains bison, a huge hump, the head hung low under a mop, short horns, a beard) | B
// (Bisontito: a toy, a big round head, a scarf of a cape, stubby legs, horn buds) — the shape; ?palette=A (chocolate
// and tan) | B (pastel cocoa) | C (alebrije) — the colours, default the shape's (?variant=B&palette=C is B's shape in
// C's colours).
// ?view=side (profile, facing right) · threequarter (from the front-right, a little above) · front (head-on) · back
// (from behind) · withfox (next to the fox)
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look;
// ?flaps=1|0 — the silhouette flaps and paper cards on/off; ?knobs=relief:0.6,… — look overrides.
// ?clip=walk (default) | idle | eat | wallow — the animation to start with (also picked in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid); ?wire=1 shows the triangles.
// ?panel=0 hides the animation panel. ?freeze=1 holds a clean standing pose for screenshots; with ?at=<s> it holds the
// clip at that time instead.
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { BisonteStage } from '~/pinata/prototype/bisonte/BisonteStage'

export const Route = createFileRoute('/prototype/bisonte')({
  validateSearch: z.object({
    variant: z.enum(['A', 'B']).catch('A'),
    palette: z.enum(['A', 'B', 'C']).optional().catch(undefined),
    view: z.enum(['side', 'threequarter', 'front', 'back', 'withfox']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'eat', 'wallow']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    wire: z.coerce.boolean().optional().catch(undefined),
    at: z.coerce.number().optional().catch(undefined),
    panel: z.coerce.number().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Bisonte — prototype' }] }),
  ssr: false,
  component: Bisonte,
})

function Bisonte() {
  const { variant, palette, view, freeze, paper, flaps, mesh, wire, knobs, clip, at, panel } = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <BisonteStage
      view={view}
      variant={variant}
      palette={palette ?? variant}
      onPick={(pick) => void navigate({ search: (prev) => ({ ...prev, ...pick }), replace: true })}
      freeze={freeze ?? false}
      paper={paper}
      flaps={flaps}
      mesh={mesh}
      wire={wire ?? false}
      knobs={knobs}
      clip={clip}
      at={at}
      panel={panel !== 0}
    />
  )
}
