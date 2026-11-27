// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El mono araña: a Geoffroy's spider monkey (Ateles geoffroyi, the Mexican species) as a creature of the piñata garden
// — an original design, built with the same technique as the fox (/prototype/pretztail) and the gorila
// (/prototype/gorila). Standing on all fours, the long prehensile tail curled up behind.
// ?variant=AA (default) | AB | AC — the three kept variants (the user's pick: shape A, 'Geoffroy clásico', the real
// proportions, in each of round 1's palettes), also picked in the animation panel's Variant menu, which swaps the model
// in place: AA 'Geoffroy' (the rufous-orange coat, charcoal limbs and cap, cream spectacles) · AB 'Negro' (the black
// coat, a tan eye ring, turquoise and marigold) · AC 'Alebrije' (marigold, cobalt and plum, fuchsia spectacles).
// ?crest=1 — the optional crest of paper cards on the crown (the 'mohawk', any variant; off by default), also the
// animation panel's Crest switch, which shows or hides it live.
// ?view=side (profile, facing right) · threequarter (from the front-right, a little above) · front (head-on) · withfox (next to the fox)
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look; ?flaps=1|0 — the silhouette flaps on/off;
// ?knobs=relief:0.6,… — look overrides (see withKnobs in paper/stripPaper.ts).
// ?clip=walk (default) | idle | eat | hang — the animation to start with (also picked in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid, for comparison); ?wire=1 shows the triangles.
// ?freeze=1 holds a clean standing pose for deterministic screenshots; with ?at=<s> it holds the clip at that time instead.
// ?cam=x,y,z and ?target=x,y,z override the view's camera (any angle, for close-ups).
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { z } from 'zod'
import { MonoStage } from '~/pinata/prototype/mono/MonoStage'

export const Route = createFileRoute('/prototype/mono')({
  validateSearch: z.object({
    variant: z.enum(['AA', 'AB', 'AC']).catch('AA'),
    crest: z.coerce.boolean().optional().catch(undefined),
    view: z.enum(['side', 'threequarter', 'front', 'withfox']).catch('threequarter'),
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
  head: () => ({ meta: [{ title: 'Mono araña — prototype' }] }),
  ssr: false,
  component: Mono,
})

function Mono() {
  const { variant, crest, view, freeze, paper, flaps, mesh, wire, knobs, clip, at, cam, target } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  // a variant picked in the panel: into the URL (replacing the entry, the other params kept), the page stays mounted
  const onVariant = (v: typeof variant) => void navigate({ search: (prev) => ({ ...prev, variant: v }), replace: true })
  return (
    <MonoStage
      view={view}
      variant={variant}
      onVariant={onVariant}
      crest={crest}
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
