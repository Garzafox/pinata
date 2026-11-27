// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El bobo: a blue-footed booby (the piquero / bobo de patas azules of the Gulf of California and Isla Isabel) as a
// creature of the piñata garden, the clown of the shore — an original design, built with the same technique as the
// garza (/prototype/garza) and the gallo (/prototype/gallo).
// ?variant=AA (default) | AB | AC — the three kept variants (the user's picks): the real booby's shape (an upright
// torpedo, a thick S-neck, a dagger bill, long crossed wings, big blue feet) in AA 'Patas azules' (the real booby's
// brown and white, turquoise feet) · AB 'Pastel' (oatmeal and cocoa, baby-blue feet) · AC 'Alebrije' (violet-black,
// turquoise bars, marigold dots). Also picked in the animation panel's Variant menu, which swaps the model in place and
// keeps the pick here.
// ?view=side (profile, facing right) · threequarter (from the front-right, a little above) · front (head-on) ·
// withfox (next to the fox)
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look;
// ?flaps=1|0 — the silhouette flaps on/off; ?knobs=relief:0.6,… — look overrides (see withKnobs in paper/stripPaper.ts).
// ?clip=walk (default: the waddle) | idle (head bobs and tilts) | eat (dips for a fish and gulps it) | flap (the wings
// open and beat) | cortejo (the blue-foot dance and sky-pointing) — the animation to start with (also in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid, for comparison).
// ?freeze=1 holds a clean standing pose for deterministic screenshots; with ?at=<s> it holds the clip at that time instead.
// ?cam=x,y,z&target=x,y,z (or x_y_z): a camera of its own (close-ups from any side).
import { useMemo } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { z } from 'zod'
import type { VARIANTS } from '~/pinata/prototype/bobo/bobo'
import { BoboStage } from '~/pinata/prototype/bobo/BoboStage'

export const Route = createFileRoute('/prototype/bobo')({
  validateSearch: z.object({
    variant: z.enum(['AA', 'AB', 'AC'] as const satisfies typeof VARIANTS).catch('AA'),
    view: z.enum(['side', 'threequarter', 'front', 'withfox']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'eat', 'flap', 'cortejo']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    at: z.coerce.number().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Bobo — prototype' }] }),
  ssr: false,
  component: Bobo,
})

function Bobo() {
  const { variant, view, freeze, paper, flaps, mesh, knobs, clip, at, cam, target } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  // a variant picked in the panel: into the URL (replacing the entry, the other params kept), the page stays mounted
  const onVariant = (v: typeof variant) => void navigate({ search: (prev) => ({ ...prev, variant: v }), replace: true })
  const camAt = useMemo(() => vec3(cam), [cam])
  const targetAt = useMemo(() => vec3(target), [target])
  return (
    <BoboStage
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
