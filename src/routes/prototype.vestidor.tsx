// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// The Vestidor: make your gardener (docs/superpowers/specs/2026-09-26-character-builder-design.md).
// ?shot=1 hides the controls and holds a still pose (screenshots) · ?o=<base64 JSON outfit> opens that outfit ·
// ?variant=A|B|C|D picks the colour picker being prototyped (./pickers.prototype.tsx in the vestidor folder).
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { z } from 'zod'
import { VestidorStage } from '~/pinata/prototype/vestidor/VestidorStage'
import { decodeOutfit, loadOutfit } from '~/pinata/prototype/vestidor/outfit'

export const Route = createFileRoute('/prototype/vestidor')({
  validateSearch: z.object({ shot: z.coerce.boolean().catch(false), o: z.string().optional().catch(undefined), variant: z.enum(['A', 'B', 'C', 'D']).catch('A') }),
  head: () => ({ meta: [{ title: 'Vestidor — prototype' }] }),
  ssr: false,
  component: Vestidor,
})

function Vestidor() {
  const { shot, o, variant } = Route.useSearch()
  const navigate = useNavigate()
  const outfit = o ? decodeOutfit(o) : loadOutfit()
  return (
    <VestidorStage
      initial={outfit}
      shot={shot}
      onDone={() => navigate({ to: '/prototype/jardin', search: { bench: false } })}
      picker={variant}
      onPicker={(v) => navigate({ to: '.', search: (p) => ({ ...p, variant: v }), replace: true })}
    />
  )
}
