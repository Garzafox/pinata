// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El alacrán: a striped bark scorpion (Centruroides vittatus, the alacrán rayado of Nuevo León) as a creature of the
// piñata garden — the first arthropod: eight jointed legs, big pincers, a segmented tail curled over its back — built
// with the same technique as the burro (/prototype/burro), its moving parts rigid hinged pieces like the gallo's wings.
// ?variant=AA (default) | CA — the two kept variants (the user's picks), both in A's straw-amber stripes: AA 'Rayado'
// (the real slender build) · CA 'De fiesta' (round 1's emperor-heavy C shape: broad pincers, a thick tail with crepe
// streamers); also the animation panel's Variant menu, which swaps the model in place and keeps the pick here.
// ?view=side (profile, facing right) · threequarter (from the front-right, a little above) · front (head-on) · withfox
//   (next to the fox) · face (the head close: eyes, mound, chelicerae)
// ?clip=walk (default) | idle | eat | sting — the animation to start with (also picked in the panel).
// ?paper=relief (default) | tiles | strips; ?flaps=1|0; ?knobs=relief:0.6,…; ?mesh=simple (default) | full.
// ?freeze=1 holds a clean standing pose for screenshots; with ?at=<s> it holds the clip at that time instead.
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { z } from 'zod'
import { AlacranStage } from '~/pinata/prototype/alacran/AlacranStage'

export const Route = createFileRoute('/prototype/alacran')({
  validateSearch: z.object({
    variant: z.enum(['AA', 'CA']).catch('AA'),
    view: z.enum(['side', 'threequarter', 'front', 'withfox', 'face']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    at: z.coerce.number().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'eat', 'sting']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
  }),
  head: () => ({ meta: [{ title: 'Alacrán — prototype' }] }),
  ssr: false,
  component: Alacran,
})

function Alacran() {
  const { variant, view, freeze, at, paper, flaps, knobs, clip, mesh } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const onVariant = (v: typeof variant) => void navigate({ search: (prev) => ({ ...prev, variant: v }), replace: true })
  return (
    <AlacranStage
      view={view}
      variant={variant}
      onVariant={onVariant}
      freeze={freeze ?? false}
      at={at}
      paper={paper}
      flaps={flaps}
      knobs={knobs}
      clip={clip}
      mesh={mesh}
    />
  )
}
