// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// La cabra: the goat of the Mexican ranchos (the Nubian and criolla goats of Nuevo León) as a creature of the piñata
// garden — an original design, built with the same technique as the fox (/prototype/pretztail), the venado and the
// burro.
// ?variant=A (Nubia: a real Nubian, Roman nose, pendulous ears, short backswept horns) | B (Cabrito: a toy kid, big
// head, horn buds, floppy ears) | C (De fiesta: a criolla buck, tall scimitar horns, horizontal ears, a long beard) —
// the shape; ?palette=A (Nubian tan) | B (pastel) | C (alebrije) — the colours, default the shape's
// (?variant=B&palette=C is B's shape in C's colours). All nine pairings are kept as permanent options.
// ?view=side (profile, facing right) · threequarter (from the front-right, a little above) · front (head-on) · back
// (from behind) · withfox (next to the fox)
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look;
// ?flaps=1|0 — the silhouette flaps and paper cards on/off; ?knobs=relief:0.6,… — look overrides.
// ?clip=walk (default) | idle | eat | hop — the animation to start with (also picked in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid); ?wire=1 shows the triangles.
// ?panel=0 hides the animation panel. ?freeze=1 holds a clean standing pose for screenshots; with ?at=<s> it holds the
// clip at that time instead.
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { CabraStage } from '~/pinata/prototype/cabra/CabraStage'

export const Route = createFileRoute('/prototype/cabra')({
  validateSearch: z.object({
    variant: z.enum(['A', 'B', 'C']).catch('A'),
    palette: z.enum(['A', 'B', 'C']).optional().catch(undefined),
    view: z.enum(['side', 'threequarter', 'front', 'back', 'withfox']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'eat', 'hop']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    wire: z.coerce.boolean().optional().catch(undefined),
    at: z.coerce.number().optional().catch(undefined),
    panel: z.coerce.number().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Cabra — prototype' }] }),
  ssr: false,
  component: Cabra,
})

function Cabra() {
  const { variant, palette, view, freeze, paper, flaps, mesh, wire, knobs, clip, at, panel } = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <CabraStage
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
