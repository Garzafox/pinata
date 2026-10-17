// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El oso hormiguero: the anteater as a creature of the piñata garden — an original design, built with the same
// technique as the burro: a long tube snout ending in a small round mouth, a deep body, knuckle-walking fore legs.
// ?variant=AA (default) | AB | AC | BA | BB | BC — the six kept variants (the user's picks), a shape then the colours it
// wears: shapes A (the giant anteater, a mane and a huge flag tail), B (a toy: big head, short fat snout, pom-pom tail);
// colours A (grizzled grey-brown with the black-and-white shoulder stripe), B (pastel lilac with a butter stripe edged
// in mint), C (golden cream with the tamandua's black vest edged in fuchsia and turquoise, the fiesta vest). Also
// picked in the panel's Variant menu, which swaps the model in place and keeps the pick here.
// ?view=side (profile, facing right) · threequarter (from the front-right, a little above) · front (head-on) · withfox (next to the fox)
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look; ?flaps=1|0 — the silhouette flaps and mane cards on/off;
// ?knobs=relief:0.6,… — look overrides (see withKnobs in paper/stripPaper.ts).
// ?clip=walk (default: the knuckle walk) | idle | eat | stand (the defensive stand) — the animation to start with (also picked in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid); ?wire=1 shows the triangles.
// ?freeze=1 holds a clean standing pose for deterministic screenshots; with ?at=<s> it holds the clip at that time instead.
// ?cam=x,y,z and ?target=x,y,z override the view's camera (any angle, for close-ups).
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import type { VARIANTS } from '~/pinata/prototype/hormiguero/hormiguero'
import { HormigueroStage } from '~/pinata/prototype/hormiguero/HormigueroStage'

export const Route = createFileRoute('/prototype/hormiguero')({
  validateSearch: z.object({
    variant: z.enum(['AA', 'AB', 'AC', 'BA', 'BB', 'BC'] as const satisfies typeof VARIANTS).catch('AA'),
    view: z.enum(['side', 'threequarter', 'front', 'withfox']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'eat', 'stand']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    wire: z.coerce.boolean().optional().catch(undefined),
    at: z.coerce.number().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Oso hormiguero — prototype' }] }),
  ssr: false,
  component: Hormiguero,
})

function Hormiguero() {
  const { variant, view, freeze, paper, flaps, mesh, wire, knobs, clip, at, cam, target } = Route.useSearch()
  const navigate = Route.useNavigate()
  // a variant picked in the panel: into the URL (replacing the entry, the other params kept), the page stays mounted
  const onVariant = (v: typeof variant) => void navigate({ search: (prev) => ({ ...prev, variant: v }), replace: true })
  return (
    <HormigueroStage
      variant={variant}
      onVariant={onVariant}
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
