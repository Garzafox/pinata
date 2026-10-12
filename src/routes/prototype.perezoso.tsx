// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El perezoso: the brown-throated three-toed sloth (Bradypus variegatus) as a creature of the piñata garden — an
// original design, built with the same technique as the fox (/prototype/pretztail), the burro and the mono araña.
// ?variant=A (Tres dedos: the real sloth, a low round shaggy body, long sprawled arms with hook claws) | B
// (Perezosito: a toy, a huge round head on a bean body, short plush limbs) — the shape; ?palette=A (real grey-brown
// with green algae tiles) | B (pastel oat and caramel, mint) | C (alebrije terracotta, marigold and turquoise rings,
// violet dots) — the colours, default the shape's (?variant=B&palette=C is B's shape in C's colours). All six pairings
// are permanent options, also the animation panel's Shape and Colours menus, which write the pick back here.
// ?view=side (profile, facing right) · threequarter (from the front-right, a little above) · front (head-on) · withfox (next to the fox) · face (a close-up of
// the face, aimed at the mouth where the frozen pose or ?clip= held at ?at= puts it)
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look; ?flaps=1|0 — the silhouette flaps on/off;
// ?knobs=relief:0.6,… — look overrides (see withKnobs in paper/stripPaper.ts).
// ?clip=walk (default: the crawl) | idle | eat | hang (from a branch) — the animation to start with (also picked in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid, for comparison); ?wire=1 shows the triangles.
// ?freeze=1 holds a clean resting pose for deterministic screenshots; with ?at=<s> it holds the clip at that time instead.
// ?cam=x,y,z and ?target=x,y,z override the view's camera (any angle, for close-ups).
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { PerezosoStage } from '~/pinata/prototype/perezoso/PerezosoStage'

export const Route = createFileRoute('/prototype/perezoso')({
  validateSearch: z.object({
    variant: z.enum(['A', 'B']).catch('A'),
    palette: z.enum(['A', 'B', 'C']).optional().catch(undefined),
    view: z.enum(['side', 'threequarter', 'front', 'withfox', 'face']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'eat', 'hang']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    wire: z.coerce.boolean().optional().catch(undefined),
    at: z.coerce.number().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Perezoso — prototype' }] }),
  ssr: false,
  component: Perezoso,
})

function Perezoso() {
  const { variant, palette, view, freeze, paper, flaps, mesh, wire, knobs, clip, at, cam, target } = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <PerezosoStage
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
      cam={cam}
      target={target}
    />
  )
}
