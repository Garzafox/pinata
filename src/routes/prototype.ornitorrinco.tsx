// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El ornitorrinco: the platypus as a creature of the piñata garden — an original design, built with the same technique
// as the burro: a long low body, the soft flat bill that opens, a flat paddle tail, sprawling legs on webbed paddles.
// ?variant=A (the real platypus) | B (a toy: round bean body, big head and eyes, a big smiling bill, big paddles) — the
// body (its monotreme cousin, the echidna that was shape C, is its own animal: /prototype/equidna);
// ?palette=A (real brown) | B (pastel caramel, periwinkle bill) | C (alebrije cobalt with marigold, fuchsia and
// turquoise) — the colours, default the body's (?variant=B&palette=C is B's body in C's colours). Both are also picked
// in the panel's Shape and Colours menus, which write them back here.
// ?view=side (profile, facing right) · threequarter (from the front-right, a little above) · front (head-on) · withfox (next to the fox)
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look; ?flaps=1|0 — the silhouette flaps on/off;
// ?knobs=relief:0.6,… — look overrides (see withKnobs in paper/stripPaper.ts).
// ?clip=walk (default: the sprawling waddle) | swim (its special, over a paper pool) | idle | eat — the animation to start with (also picked in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid); ?wire=1 shows the triangles.
// ?freeze=1 holds a clean standing pose for deterministic screenshots; with ?at=<s> it holds the clip at that time instead.
// ?cam=x,y,z and ?target=x,y,z override the view's camera (any angle, for close-ups).
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { OrnitorrincoStage } from '~/pinata/prototype/ornitorrinco/OrnitorrincoStage'

export const Route = createFileRoute('/prototype/ornitorrinco')({
  validateSearch: z.object({
    variant: z.enum(['A', 'B']).catch('A'),
    palette: z.enum(['A', 'B', 'C']).optional().catch(undefined),
    view: z.enum(['side', 'threequarter', 'front', 'withfox']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'swim', 'idle', 'eat']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    wire: z.coerce.boolean().optional().catch(undefined),
    at: z.coerce.number().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Ornitorrinco — prototype' }] }),
  ssr: false,
  component: Ornitorrinco,
})

function Ornitorrinco() {
  const { variant, palette, view, freeze, paper, flaps, mesh, wire, knobs, clip, at, cam, target } = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <OrnitorrincoStage
      variant={variant}
      palette={palette ?? variant}
      // a shape or colours picked in the panel: into the URL (replacing the entry, the other params kept)
      onPick={(pick) => void navigate({ search: (prev) => ({ ...prev, ...pick }), replace: true })}
      view={view}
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
