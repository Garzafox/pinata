// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// Mariachi: a piñata-garden human in a traje de charro with a Tlaloc mask (see src/pinata/prototype/mariachi).
// ?variant=A (Mosaico · turquoise, sombrero, guitar) | B (Madera · painted wood, rain cloud, trumpet) | C (Vasija · clay jar, maize, guitarrón); ← / → cycle them.
// ?view=threequarter (default) | front | side | back | face (the mask close up) | torso | legs (joints close up) | withfox (scale) | lineup (all three).
// ?clip=play (default) | idle | walk | wave | hands (a joint check) — also picked in the animation panel.
// ?freeze=1 holds a relaxed standing pose; ?bar=0 hides the variant bar and the panel (screenshots); ?wire=1 draws the mesh;
// ?bare=1 leaves the instrument off.
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { MariachiStage } from '~/pinata/prototype/mariachi/MariachiStage'

export const Route = createFileRoute('/prototype/mariachi')({
  validateSearch: z.object({
    variant: z.enum(['A', 'B', 'C']).catch('A'),
    view: z.enum(['front', 'threequarter', 'side', 'face', 'torso', 'legs', 'back', 'withfox', 'lineup']).catch('threequarter'),
    bar: z.coerce.boolean().optional().catch(undefined),
    freeze: z.coerce.boolean().optional().catch(undefined),
    clip: z.enum(['play', 'idle', 'walk', 'wave', 'hands']).optional().catch(undefined),
    wire: z.coerce.boolean().optional().catch(undefined),
    bare: z.coerce.boolean().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Mariachi — prototype' }] }),
  ssr: false,
  component: Mariachi,
})

function Mariachi() {
  const { variant, view, bar, freeze, clip, wire, bare } = Route.useSearch()
  return <MariachiStage variant={variant} view={view} bar={bar ?? true} freeze={freeze ?? false} clip={clip} wire={wire ?? false} bare={bare ?? false} />
}
