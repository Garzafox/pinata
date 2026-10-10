// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El hipopótamo: a common hippopotamus as a piñata of the garden — an original design, built with the same technique
// as the fox (/prototype/pretztail), the elefante and the oso. Walking on the spot.
// ?variant=real (default) | fiesta — the coat, also picked in the animation panel's Variant menu: real (slate
// lavender-grey with pink, bright cuffs and a collar) · fiesta (a cobalt alebrije with marigold and fuchsia chevrons).
// ?stage=adulto (default) | cria — the age, also picked in the panel: the cría a toy-like calf about two thirds of the
// adult's height, built at its own size.
// ?view=side (profile, facing right) · threequarter (from the front-right, a little above) · front (head-on) · withfox
// (next to the fox) · family (the cría beside the adulto); each framed for the stage.
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look; ?flaps=1|0 — the silhouette flaps on/off;
// ?knobs=relief:0.6,… — look overrides (see withKnobs in paper/stripPaper.ts).
// ?clip=walk (default) | idle | eat | yawn — the animation to start with (also picked in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid, for comparison).
// ?freeze=1 holds a clean standing pose for deterministic screenshots; with ?at=<s> it holds the clip at that time instead.
// ?cam=x,y,z and ?target=x,y,z override the view's camera (any angle, for close-ups).
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useCallback } from 'react'
import { z } from 'zod'
import { HipopotamoStage } from '~/pinata/prototype/hipopotamo/HipopotamoStage'

export const Route = createFileRoute('/prototype/hipopotamo')({
  validateSearch: z.object({
    variant: z.enum(['real', 'fiesta']).catch('real'),
    stage: z.enum(['adulto', 'cria']).catch('adulto'),
    view: z.enum(['side', 'threequarter', 'front', 'withfox', 'family']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'eat', 'yawn']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    at: z.coerce.number().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Hipopótamo — prototype' }] }),
  ssr: false,
  component: Hipopotamo,
})

function Hipopotamo() {
  const { variant, stage, view, freeze, paper, flaps, mesh, knobs, clip, at, cam, target } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  // a coat or a stage picked in the panel: into the URL (replacing the entry, the other params kept), the page stays
  // mounted and swaps the model in the running canvas
  const onCoat = useCallback((v: typeof variant) => void navigate({ search: (prev) => ({ ...prev, variant: v }), replace: true }), [navigate])
  const onStage = useCallback((st: typeof stage) => void navigate({ search: (prev) => ({ ...prev, stage: st }), replace: true }), [navigate])
  return (
    <HipopotamoStage
      view={view}
      coat={variant}
      onCoat={onCoat}
      stage={stage}
      onStage={onStage}
      freeze={freeze ?? false}
      paper={paper}
      flaps={flaps}
      mesh={mesh}
      knobs={knobs}
      clip={clip}
      at={at}
      cam={cam}
      target={target}
    />
  )
}
