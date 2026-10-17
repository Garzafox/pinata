// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El camello: a one-humped dromedary as a creature of the piñata garden — an original design, built with the same
// technique as the fox (/prototype/pretztail), the llama and the jirafa. Calm and a little aloof, chewing its cud: one
// soft hump, a neck in a deep U, a droopy split lip and sleepy heavy-lidded eyes; it paces, browses a thorny twig and
// kneels (the cush).
// ?stage=adulto (default) | cria — the age, also picked in the animation panel's Stage menu: the adulto the real
// dromedary · the cría a toy-like young camel (a big head, a short muzzle, big eyes, a short thick neck, a small round
// hump, short thick legs) about 0.58 of the adult's height, built at its own size.
// ?variant=A (default) | B | C — the colours, also picked in the panel's Variant menu, on either stage: A 'Caramelo'
// (caramel with turquoise, hot pink and marigold) · B 'Mantequilla' (butter cream with lavender, mint and bubblegum
// pink) · C 'Fiesta' (chocolate with an alebrije saddle blanket, tassels and pompoms).
// ?view=side (profile, facing right) · threequarter · front (head-on) · withfox (next to the fox) · face · facefront ·
// mouth (close-ups; mouth aims at the eat clip's twig: use it with ?clip=eat&freeze=1&at=<s>).
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look;
// ?flaps=1|0 — the silhouette flaps and paper cards on/off; ?knobs=relief:0.6,… — look overrides.
// ?clip=walk (default) | idle | eat | kneel — the animation to start with (also picked in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid); ?wire=1 shows the triangles.
// ?freeze=1 holds a clean standing pose for screenshots; with ?at=<s> it holds the clip at that time instead.
// ?cam=x,y,z and ?target=x,y,z override the view's camera (any angle, for close-ups).
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useCallback } from 'react'
import { z } from 'zod'
import type { CAMELLO_VIEWS } from '~/pinata/prototype/camello/CamelloStage'
import { CamelloStage } from '~/pinata/prototype/camello/CamelloStage'

export const Route = createFileRoute('/prototype/camello')({
  validateSearch: z.object({
    variant: z.enum(['A', 'B', 'C']).catch('A'),
    stage: z.enum(['adulto', 'cria']).catch('adulto'),
    view: z.enum(
      ['side', 'threequarter', 'front', 'withfox', 'face', 'facefront', 'mouth'] as const satisfies typeof CAMELLO_VIEWS,
    ).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'eat', 'kneel']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    wire: z.coerce.boolean().optional().catch(undefined),
    at: z.coerce.number().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Camello — prototype' }] }),
  ssr: false,
  component: Camello,
})

function Camello() {
  const { variant, stage, view, freeze, paper, flaps, mesh, wire, knobs, clip, at, cam, target } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  // a variant or a stage picked in the panel: into the URL (replacing the entry, the other params kept); the page stays
  // mounted and swaps the model in the running canvas
  const onVariant = useCallback((v: typeof variant) => void navigate({ search: (prev) => ({ ...prev, variant: v }), replace: true }), [navigate])
  const onStage = useCallback((st: typeof stage) => void navigate({ search: (prev) => ({ ...prev, stage: st }), replace: true }), [navigate])
  return (
    <CamelloStage
      view={view}
      stage={stage}
      variant={variant}
      onStage={onStage}
      onVariant={onVariant}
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
