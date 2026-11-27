// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// The zoo: every piñata model on one stage, side by side at their real sizes (see ZooStage.tsx). Every setting is in
// the URL: ?clip=move|idle|show (default move) · ?anim=1|0 · ?flaps=1|0 · ?focus=<one of them> (a close-up: fox,
// burro, colibri, ajolote, cerdo, caballo, carnero, cocodrilo, conejo, gallo, jaguar, llama, monarca, tortuga, vaca;
// the humano's tecuani, hojalatero, cartonera; the mariachi's mosaico, madera, vasija)
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { z } from 'zod'
import { CAST_KEYS, ZooStage } from '~/pinata/prototype/zoo/ZooStage'

/** a switch: the router keeps it as a boolean once set, but a typed URL says 1 or 0 */
const flag = (fallback: boolean) =>
  z
    .union([z.boolean(), z.number(), z.string()])
    .transform((v) => v === true || v === 1 || v === '1' || v === 'true')
    .catch(fallback)

export const Route = createFileRoute('/prototype/zoo')({
  validateSearch: z.object({
    clip: z.enum(['move', 'idle', 'show']).catch('move'),
    anim: flag(true),
    flaps: flag(true),
    // the cast's keys live in the Stage (three, R3F), so the component checks them; here any string passes
    focus: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Zoo — prototype' }] }),
  ssr: false,
  component: Zoo,
})

function Zoo() {
  const search = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  // an unknown key is no focus, as before the check moved here
  const focus = search.focus && CAST_KEYS.includes(search.focus) ? search.focus : undefined
  return <ZooStage settings={{ ...search, focus }} onChange={(next) => navigate({ search: (prev) => ({ ...prev, ...next }), replace: true })} />
}
