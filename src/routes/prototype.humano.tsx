// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// Humano: a look test for humans in the piñata garden (Viva Piñata–style masked people, not paper mosaic).
// ?variant=A (Tecuani · painted wood) | B (Hojalatero · tin) | C (Cartonera · papier-mâché); ← / → cycle them.
// ?view=threequarter (default) | front | side | back | face (the mask close up) | torso | legs (joints close up) | withfox (scale) | lineup (all three).
// ?clip=idle (default) | walk | wave | hands (a joint check) | chop (an axe swing) — also picked in the animation panel.
// ?freeze=1 holds a relaxed standing pose; ?bar=0 hides the variant bar and the panel (screenshots); ?wire=1 draws the mesh.
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { HumanoStage } from '~/pinata/prototype/humano/HumanoStage'

export const Route = createFileRoute('/prototype/humano')({
  validateSearch: z.object({
    variant: z.enum(['A', 'B', 'C']).catch('A'),
    view: z.enum(['front', 'threequarter', 'side', 'face', 'torso', 'legs', 'back', 'withfox', 'lineup']).catch('threequarter'),
    bar: z.coerce.boolean().optional().catch(undefined),
    freeze: z.coerce.boolean().optional().catch(undefined),
    clip: z.enum(['idle', 'walk', 'wave', 'hands', 'chop']).optional().catch(undefined),
    wire: z.coerce.boolean().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Humano — prototype' }] }),
  ssr: false,
  component: Humano,
})

function Humano() {
  const { variant, view, bar, freeze, clip, wire } = Route.useSearch()
  return <HumanoStage variant={variant} view={view} bar={bar ?? true} freeze={freeze ?? false} clip={clip} wire={wire ?? false} />
}
