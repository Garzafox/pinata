// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El armadillo: the nine-banded armadillo that digs in Nuevo León's scrub and gardens, as a piñata garden creature —
// an original design, built with the same technique as the burro, the tortuga and the rinoceronte: a soft body under
// an arched shell of ridged bands, a long snout under a head shield, tall ears, digging claws and a ringed tail.
// ?variant=CB (default) | AB | BB — the three kept variants (the user's picks: each of round 1's shapes in B's peach and
// lilac toy colours), also picked in the animation panel's Variant menu, which swaps the model in place and keeps the
// pick here: CB 'Bolita' (the three-banded take: a round knobbly shell, three wide bands, a stubby armoured tail) ·
// AB 'Nueve bandas' (the real proportions: nine bands, a long snout, tall ears, a long ringed tail) · BB 'Juguete' (a
// toy: a big head, a round high dome, short legs, seven bands).
// ?view=side (profile, facing right) · threequarter (from the front-right, a little above) · front (head-on) · withfox (next to the fox)
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look; ?flaps=1|0 — the belly's outline flaps on/off;
// ?knobs=relief:0.6,… — look overrides (see withKnobs in paper/stripPaper.ts).
// ?clip=walk (default) | idle | eat | bolita — the animation to start with (also picked in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid); ?wire=1 shows the triangles.
// ?freeze=1 holds a clean standing pose for deterministic screenshots; with ?at=<s> it holds the clip at that time instead.
// ?cam=x,y,z and ?target=x,y,z override the view's camera (any angle, for close-ups).
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { z } from 'zod'
import { ArmadilloStage } from '~/pinata/prototype/armadillo/ArmadilloStage'

export const Route = createFileRoute('/prototype/armadillo')({
  validateSearch: z.object({
    variant: z.enum(['CB', 'AB', 'BB']).catch('CB'),
    view: z.enum(['side', 'threequarter', 'front', 'withfox']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'eat', 'bolita']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    wire: z.coerce.boolean().optional().catch(undefined),
    at: z.coerce.number().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Armadillo — prototype' }] }),
  ssr: false,
  component: Armadillo,
})

function Armadillo() {
  const { variant, view, freeze, paper, flaps, mesh, wire, knobs, clip, at, cam, target } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  // a variant picked in the panel: into the URL (replacing the entry, the other params kept), the page stays mounted
  const onVariant = (v: typeof variant) => void navigate({ search: (prev) => ({ ...prev, variant: v }), replace: true })
  return (
    <ArmadilloStage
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
