// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El pavorreal: a male Indian peafowl as a creature of the piñata garden — an original design, built with the same
// technique as the gallo (/prototype/gallo) and the pato (/prototype/pato). Its train trails closed behind it and rises
// into the eye-spotted fan in the display.
// ?variant=real (default) | dulce | fiesta — the three kept variants (the user's picks: the one shape in three
// colourings), also picked in the animation panel's Variant menu, which swaps the model in place and keeps the pick
// here: real 'Real' (the real bird: cobalt, a bronze-green mantle and train, copper-to-navy eye-spots) · dulce 'Dulce'
// (candy: turquoise, a lime mantle, marigold and fuchsia wing bars and eye-spots) · fiesta 'Fiesta' (the alebrije:
// cobalt with marigold, fuchsia and turquoise collar rings down the neck, a multicolour fan).
// ?view=side (profile, facing right) · threequarter (from the front-right, a little above) · front (head-on) ·
// withfox (next to the fox) · display (the display's open fan, from the front three-quarter)
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look;
// ?flaps=1|0 — the silhouette flaps on/off; ?knobs=relief:0.6,… — look overrides (see withKnobs in paper/stripPaper.ts).
// ?clip=walk (default) | idle | eat (pecking grain) | flap (wing flapping) | display (the fan) — the animation to start
// with (also picked in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid, for comparison).
// ?freeze=1 holds a clean standing pose (with view=display, the full fan) for deterministic screenshots; with ?at=<s> it
// holds the clip at that time instead.
// ?cam=x,y,z&target=x,y,z (or x_y_z): a camera of its own (close-ups from any side, e.g. low in front into the bill).
import { useMemo } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { z } from 'zod'
import { PavorrealStage } from '~/pinata/prototype/pavorreal/PavorrealStage'

export const Route = createFileRoute('/prototype/pavorreal')({
  validateSearch: z.object({
    variant: z.enum(['real', 'dulce', 'fiesta']).catch('real'),
    view: z.enum(['side', 'threequarter', 'front', 'withfox', 'display']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'eat', 'flap', 'display']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    at: z.coerce.number().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Pavorreal — prototype' }] }),
  ssr: false,
  component: Pavorreal,
})

function Pavorreal() {
  const { variant, view, freeze, paper, flaps, mesh, knobs, clip, at, cam, target } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  // a variant picked in the panel: into the URL (replacing the entry, the other params kept), the page stays mounted
  const onVariant = (v: typeof variant) => void navigate({ search: (prev) => ({ ...prev, variant: v }), replace: true })
  const camAt = useMemo(() => vec3(cam), [cam])
  const targetAt = useMemo(() => vec3(target), [target])
  return (
    <PavorrealStage
      view={view}
      variant={variant}
      onVariant={onVariant}
      freeze={freeze ?? false}
      paper={paper}
      flaps={flaps}
      mesh={mesh}
      knobs={knobs}
      clip={clip}
      at={at}
      cam={camAt}
      target={targetAt}
    />
  )
}

/** "x,y,z" (or "x_y_z") → a point, or undefined */
function vec3(s: string | undefined): [number, number, number] | undefined {
  const v = s?.split(/[ ,_]/).map(Number)
  return v && v.length === 3 && v.every(Number.isFinite) ? [v[0]!, v[1]!, v[2]!] : undefined
}
