// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// Gente: candidate humans for the piñata garden, one per variant, for the user to pick from (see
// src/pinata/prototype/gente/gente.ts). ← / → cycle them.
// ?variant=viejito (default) | pinatero | chinelo | curandera | alebrijero | calavera | quijote | sancho | luchador | mariposa | pirata1 | guardia1 | leafos (the game's own model, on the shared rig) | leafosF3 (rebuilt) | fridaA | fridaB | fridaC (Frida Kahlo)
// ?view=threequarter (default) | front | side | back | face (the mask close up) | below (the face from under the chin) | torso | legs (joints close up) | withfox (scale) | lineup (all of them) | pair (Don Quijote and Sancho Panza).
// ?clip=idle (default) | walk | wave | hands (a joint check) | special (the character's own clip) | recite (Don Quijote recites a poem) | chop (an axe swing) — also in the animation panel.
// ?freeze=1 holds a relaxed standing pose; ?bar=0 hides the variant bar and the panel (screenshots); ?wire=1 draws the mesh; ?undress=1 starts undressed.
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { GenteStage } from '~/pinata/prototype/gente/GenteStage'

export const Route = createFileRoute('/prototype/gente')({
  validateSearch: z.object({
    variant: z.enum(['viejito', 'pinatero', 'chinelo', 'curandera', 'alebrijero', 'calavera', 'quijote', 'sancho', 'luchador', 'mariposa', 'pirata1', 'guardia1', 'leafos', 'leafosF3', 'fridaA', 'fridaB', 'fridaC']).catch('viejito'),
    view: z.enum(['front', 'threequarter', 'side', 'face', 'below', 'torso', 'legs', 'back', 'withfox', 'lineup', 'pair']).catch('threequarter'),
    bar: z.coerce.boolean().optional().catch(undefined),
    freeze: z.coerce.boolean().optional().catch(undefined),
    clip: z.enum(['idle', 'walk', 'wave', 'hands', 'special', 'recite', 'chop']).optional().catch(undefined),
    wire: z.coerce.boolean().optional().catch(undefined),
    undress: z.coerce.boolean().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Gente — prototype' }] }),
  ssr: false,
  component: Gente,
})

function Gente() {
  const { variant, view, bar, freeze, clip, wire, undress } = Route.useSearch()
  return <GenteStage variant={variant} view={view} bar={bar ?? true} freeze={freeze ?? false} clip={clip} wire={wire ?? false} undress={undress ?? false} />
}
