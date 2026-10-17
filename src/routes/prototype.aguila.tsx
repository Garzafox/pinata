// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El águila: the golden eagle (Aquila chrysaetos), Mexico's águila real, the bird on the flag, as a piñata garden bird —
// an original design, built with the same technique as the zopilote (an SDF body in tile-mosaic paper, a hooked bill
// that opens as a V, hinged wings).
// ?variant=AA (default) | CC — the two kept variants (the user's picks), a shape then the colours it wears: AA the real
// golden eagle in its own browns, CC the harpy eagle (Harpia harpyja) in alebrije colours. Also picked in the
// animation panel's Variant menu, which swaps the model in place and keeps the pick here.
// ?view=side (profile, facing right) · threequarter · front (head-on) · withfox (next to the fox) · low
// ?paper=relief (default) | tiles | strips; ?flaps=1|0; ?knobs=relief:0.6,… (see withKnobs in paper/stripPaper.ts).
// ?clip=walk (default) | idle | eat (tearing a paper scrap under one foot) | flap | mantle (wings spread forward, a cry)
// — the animation to start with (also picked in the panel).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid, for comparison).
// ?freeze=1 holds a clean standing pose for deterministic screenshots; with ?at=<s> it holds the clip at that time instead.
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { z } from 'zod'
import type { VARIANTS } from '~/pinata/prototype/aguila/aguila'
import { AguilaStage } from '~/pinata/prototype/aguila/AguilaStage'

export const Route = createFileRoute('/prototype/aguila')({
  validateSearch: z.object({
    variant: z.enum(['AA', 'CC'] as const satisfies typeof VARIANTS).catch('AA'),
    view: z.enum(['side', 'threequarter', 'front', 'withfox', 'low']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'eat', 'flap', 'mantle']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    at: z.coerce.number().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Águila — prototype' }] }),
  ssr: false,
  component: Aguila,
})

function Aguila() {
  const { variant, view, freeze, paper, flaps, mesh, knobs, clip, at } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  // a variant picked in the panel: into the URL (replacing the entry, the other params kept), the page stays mounted
  const onVariant = (v: typeof variant) => void navigate({ search: (prev) => ({ ...prev, variant: v }), replace: true })
  return (
    <AguilaStage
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
    />
  )
}
