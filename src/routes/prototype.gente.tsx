// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// Gente: candidate humans for the piñata garden, one per variant, for the user to pick from (see
// src/pinata/prototype/gente/gente.ts). ← / → cycle them.
// ?variant=viejito (default) | pinatero | chinelo | curandera | alebrijero | calavera | quijote | sancho | luchador | mariposa
// ?view=threequarter (default) | front | side | back | face (the mask close up) | below (the face from under the chin) | torso | legs (joints close up) | withfox (scale) | lineup (all of them) | pair (Don Quijote and Sancho Panza) | options (a character's options in a row).
// ?look=A1 (default) | A2 | A3 | C1 | C2 | C3 — a character's option (Mariposa's heads); ↑ / ↓ cycle them.
// ?clip=idle (default) | walk | wave | hands (a joint check) | special (the character's own clip) | recite (Don Quijote recites a poem) — also in the animation panel.
// ?freeze=1 holds a relaxed standing pose; ?bar=0 hides the variant bar and the panel (screenshots); ?wire=1 draws the mesh.
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { GenteStage } from '~/pinata/prototype/gente/GenteStage'

export const Route = createFileRoute('/prototype/gente')({
  validateSearch: z.object({
    variant: z.enum(['viejito', 'pinatero', 'chinelo', 'curandera', 'alebrijero', 'calavera', 'quijote', 'sancho', 'luchador', 'mariposa', 'pirata1', 'guardia1']).catch('viejito'),
    view: z.enum(['front', 'threequarter', 'side', 'face', 'below', 'torso', 'legs', 'back', 'withfox', 'lineup', 'pair', 'options']).catch('threequarter'),
    look: z.enum(['A1', 'A2', 'A3', 'C1', 'C2', 'C3']).optional().catch(undefined),
    bar: z.coerce.boolean().optional().catch(undefined),
    freeze: z.coerce.boolean().optional().catch(undefined),
    clip: z.enum(['idle', 'walk', 'wave', 'hands', 'special', 'recite']).optional().catch(undefined),
    wire: z.coerce.boolean().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Gente — prototype' }] }),
  ssr: false,
  component: Gente,
})

function Gente() {
  const { variant, look, view, bar, freeze, clip, wire } = Route.useSearch()
  return <GenteStage variant={variant} look={look} view={view} bar={bar ?? true} freeze={freeze ?? false} clip={clip} wire={wire ?? false} />
}
