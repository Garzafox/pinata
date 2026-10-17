// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El tapir: Baird's tapir (danta, Tapirus bairdii) of the Chiapas and Yucatán jungles as a creature of the piñata
// garden — an original design, built with the same technique as the fox and the jabalí.
// ?variant=AA (default) | AB | AC — the kept variants (the user's picks): the real Baird's tapir in A Baird's dusky
// grey-brown with a cream throat, B the calf's watermelon stripes and spots, or C a fiesta Malayan saddle. Also picked
// in the panel's Variant menu, which swaps the model in place and keeps the pick here.
// ?view=side (profile, facing right) · threequarter (from the front-right, a little above) · front (head-on) · withfox
// (next to the fox)
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look;
// ?flaps=1|0 — the silhouette flaps on/off; ?knobs=relief:0.6,… — look overrides (see withKnobs in paper/stripPaper.ts).
// ?clip=walk (default) | idle | eat (browses a leaf) | whistle (the nose-up call) — the animation to start with.
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid, for comparison); ?wire=1 shows the triangles.
// ?freeze=1 holds a clean standing pose for deterministic screenshots; with ?at=<s> it holds the clip at that time instead.
// ?cam=x,y,z and ?target=x,y,z override the view's camera (any angle, for close-ups).
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import type { VARIANTS } from '~/pinata/prototype/tapir/tapir'
import { TapirStage } from '~/pinata/prototype/tapir/TapirStage'

const v3 = (s: string | undefined): [number, number, number] | undefined => {
  // (x,y,z or x_y_z: the screenshot script splits its extra params on commas)
  const n = s?.split(/[,_]/).map(Number)
  return n && n.length === 3 && n.every(Number.isFinite) ? [n[0]!, n[1]!, n[2]!] : undefined
}

export const Route = createFileRoute('/prototype/tapir')({
  validateSearch: z.object({
    view: z.enum(['side', 'threequarter', 'front', 'withfox']).catch('threequarter'),
    variant: z.enum(['AA', 'AB', 'AC'] as const satisfies typeof VARIANTS).catch('AA'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'eat', 'whistle']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    wire: z.coerce.boolean().optional().catch(undefined),
    at: z.coerce.number().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Tapir — prototype' }] }),
  ssr: false,
  component: Tapir,
})

function Tapir() {
  const { view, variant, freeze, paper, flaps, mesh, wire, knobs, clip, at, cam, target } = Route.useSearch()
  const navigate = Route.useNavigate()
  // a variant picked in the panel: into the URL (replacing the entry, the other params kept), the page stays mounted
  const onVariant = (v: typeof variant) => void navigate({ search: (prev) => ({ ...prev, variant: v }), replace: true })
  return (
    <TapirStage
      view={view}
      variant={variant}
      onVariant={onVariant}
      freeze={freeze ?? false}
      paper={paper}
      flaps={flaps}
      mesh={mesh}
      wire={wire ?? false}
      knobs={knobs}
      clip={clip}
      at={at}
      cam={v3(cam)}
      target={v3(target)}
    />
  )
}
