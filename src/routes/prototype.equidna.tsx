// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// La equidna: the short-beaked echidna as a creature of the piñata garden — an original design, built with the same
// technique as the burro: a high round dome of sculpted spines, a thin tube snout whose tip opens, digging claws.
// (It began as the ornitorrinco's third body and was split out as its own animal.)
// ?palette=A (real brown) | B (pastel caramel, periwinkle snout) | C (default: alebrije cobalt with marigold, fuchsia and
// turquoise spines, a coral snout) — the colours, also picked in the panel's Colours menu, which writes it back here.
// ?view=side (profile, facing right) · threequarter (from the front-right, a little above) · front (head-on) · withfox (next to the fox)
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look; ?flaps=1|0 — the silhouette flaps on/off;
// ?knobs=relief:0.6,… — look overrides (see withKnobs in paper/stripPaper.ts).
// ?clip=walk (default: the waddle) | dig (its special: digging in nose-first) | idle | eat — the animation to start with (also picked in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid); ?wire=1 shows the triangles.
// ?freeze=1 holds a clean standing pose for deterministic screenshots; with ?at=<s> it holds the clip at that time instead.
// ?cam=x,y,z and ?target=x,y,z override the view's camera (any angle, for close-ups).
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { EquidnaStage } from '~/pinata/prototype/equidna/EquidnaStage'

export const Route = createFileRoute('/prototype/equidna')({
  validateSearch: z.object({
    palette: z.enum(['A', 'B', 'C']).catch('C'),
    view: z.enum(['side', 'threequarter', 'front', 'withfox']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'dig', 'idle', 'eat']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    wire: z.coerce.boolean().optional().catch(undefined),
    at: z.coerce.number().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Equidna — prototype' }] }),
  ssr: false,
  component: Equidna,
})

function Equidna() {
  const { palette, view, freeze, paper, flaps, mesh, wire, knobs, clip, at, cam, target } = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <EquidnaStage
      palette={palette}
      // colours picked in the panel: into the URL (replacing the entry, the other params kept)
      onPick={(p) => void navigate({ search: (prev) => ({ ...prev, palette: p }), replace: true })}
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
