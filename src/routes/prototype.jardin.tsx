// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// How much Minecraft should building the garden plot be? Three variants, switchable with ?variant= (← / → too):
//   A  ready-made paper pieces snapped onto a 1 m grid, plus digging / raising the ground
//   B  half-metre voxel blocks, but only inside your plot; the park around it is hand-made
//   C  1 m voxel blocks everywhere, the whole park streamed in chunks
// A burro wanders each one, for scale and to judge the style next to a real piñata.
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { Switcher } from '~/pinata/prototype/jardin/common'
import { VariantA } from '~/pinata/prototype/jardin/VariantA'
import { VariantB } from '~/pinata/prototype/jardin/VariantB'
import { VariantC } from '~/pinata/prototype/jardin/VariantC'

export const Route = createFileRoute('/prototype/jardin')({
  validateSearch: z.object({ variant: z.enum(['A', 'B', 'C']).catch('A') }),
  head: () => ({ meta: [{ title: 'Jardín — prototype' }] }),
  ssr: false,
  component: Jardin,
})

function Jardin() {
  const { variant } = Route.useSearch()
  return (
    <>
      {variant === 'A' && <VariantA />}
      {variant === 'B' && <VariantB />}
      {variant === 'C' && <VariantC />}
      <Switcher current={variant} />
    </>
  )
}
