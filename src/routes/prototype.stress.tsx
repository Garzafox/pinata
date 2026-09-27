// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// Many piñatas on one screen, to see what a frame costs and where (see StressStage.tsx). Every setting is in the URL:
// ?n=1|4|9|16|25|36|50|75|100 (default 16) · ?species=fox,burro,colibri,ajolote (default all) · ?surface=paper|plain|wire ·
// ?mesh=simple|full · ?flaps=1|0 · ?anim=1|0 · ?dpr=1|2
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { z } from 'zod'
import { COUNTS, SPECIES, type Species, type StressSettings, StressStage } from '~/pinata/prototype/stress/StressStage'

/** a switch: the router keeps it as a boolean once set, but a typed URL says 1 or 0 */
const flag = (fallback: boolean) =>
  z
    .union([z.boolean(), z.number(), z.string()])
    .transform((v) => v === true || v === 1 || v === '1' || v === 'true')
    .catch(fallback)

export const Route = createFileRoute('/prototype/stress')({
  validateSearch: z.object({
    n: z.coerce
      .number()
      .refine((v) => (COUNTS as readonly number[]).includes(v))
      .catch(16),
    // a comma list when typed, an array once the router has written it back
    species: z
      .union([z.string(), z.array(z.string())])
      .transform((v) => (typeof v === 'string' ? v.split(',') : v).filter((x): x is Species => (SPECIES as readonly string[]).includes(x)))
      .refine((v) => v.length > 0)
      .catch([...SPECIES]),
    surface: z.enum(['paper', 'plain', 'wire']).catch('paper'),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    flaps: flag(true),
    anim: flag(true),
    dpr: z.coerce
      .number()
      .refine((v): v is 1 | 2 => v === 1 || v === 2)
      .catch(2),
  }),
  head: () => ({ meta: [{ title: 'Stress — prototype' }] }),
  ssr: false,
  component: Stress,
})

function Stress() {
  const search = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const settings: StressSettings = { ...search, dpr: search.dpr as 1 | 2 }
  return (
    <StressStage
      settings={settings}
      onChange={(next) =>
        navigate({ search: (prev) => ({ ...prev, ...next }), replace: true })
      }
    />
  )
}
