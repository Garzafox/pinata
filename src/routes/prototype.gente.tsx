// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// Gente: candidate humans for the piñata garden, one per variant, for the user to pick from (see
// src/pinata/prototype/gente/gente.ts). ← / → cycle them.
// ?variant=viejito (default) | pinatero | chinelo | curandera | alebrijero | calavera | quijote | sancho | luchador | mariposa
// ?view=threequarter (default) | front | side | back | face (the mask close up) | below (the face from under the chin) | torso | legs (joints close up) | withfox (scale) | lineup (all of them) | heads (Don Quijote's head options) | noses, nosesSide (head B's nose options).
// ?head=A (default) | B | B1…B4 (B with other noses) | C | D | E — Don Quijote's head options (↑ / ↓); view=heads shows them side by side.
// ?clip=idle (default) | walk | wave | hands (a joint check) | special (the character's own clip) | recite (Don Quijote recites a poem) — also in the animation panel.
// ?freeze=1 holds a relaxed standing pose; ?bar=0 hides the variant bar and the panel (screenshots); ?wire=1 draws the mesh.
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { GenteStage } from '~/pinata/prototype/gente/GenteStage'

export const Route = createFileRoute('/prototype/gente')({
  validateSearch: z.object({
    variant: z.enum(['viejito', 'pinatero', 'chinelo', 'curandera', 'alebrijero', 'calavera', 'quijote', 'sancho', 'luchador', 'mariposa']).catch('viejito'),
    view: z.enum(['front', 'threequarter', 'side', 'face', 'below', 'torso', 'legs', 'back', 'withfox', 'lineup', 'heads', 'noses', 'nosesSide']).catch('threequarter'),
    head: z.enum(['A', 'B', 'B1', 'B2', 'B3', 'B4', 'C', 'D', 'E']).optional().catch(undefined),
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
  const { variant, head, view, bar, freeze, clip, wire } = Route.useSearch()
  return <GenteStage variant={variant} head={head} view={view} bar={bar ?? true} freeze={freeze ?? false} clip={clip} wire={wire ?? false} />
}
