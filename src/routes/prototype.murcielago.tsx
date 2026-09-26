// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El murciélago: a fruit bat as a creature of the piñata garden — an original design (Mexico's fruit and nectar bats
// with a flying fox's round toy face), built with the same technique as the fox (/prototype/pretztail), the colibrí
// and the monarca. Hovering on its wings; hanging from a branch; eating a pitaya on the wing.
// ?view=side (profile, facing right) · threequarter (from the front-right, facing left) · front (head-on) ·
// top (from above, the wings spread) · withfox (by the fox, at its real size) · face | mouth | hang (close-ups)
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look;
// ?flaps=1|0 — the silhouette flaps on/off; ?knobs=relief:0.6,… — look overrides (see withKnobs).
// ?clip=fly (default) | hang | eat | glide | attack — the animation to start with (also picked in the panel).
// ?freeze=1 holds a fixed pose (flying, wings fully spread) for deterministic screenshots; with ?at=<s> it holds the
// clip at that time instead. ?rate=0.4 starts the clip slowed down (the panel's Rate).
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { MurcielagoStage } from '~/pinata/prototype/murcielago/MurcielagoStage'

export const Route = createFileRoute('/prototype/murcielago')({
  validateSearch: z.object({
    view: z.enum(['side', 'threequarter', 'front', 'top', 'withfox', 'face', 'mouth', 'hang']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['fly', 'hang', 'eat', 'glide', 'attack']).optional().catch(undefined),
    at: z.coerce.number().optional().catch(undefined),
    rate: z.coerce.number().min(0.1).max(2.5).optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Murciélago — prototype' }] }),
  ssr: false,
  component: Murcielago,
})

function Murcielago() {
  const { view, freeze, paper, flaps, knobs, clip, at, rate } = Route.useSearch()
  return <MurcielagoStage view={view} freeze={freeze ?? false} paper={paper} flaps={flaps} knobs={knobs} clip={clip} at={at} rate={rate} />
}
