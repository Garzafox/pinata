// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El delfín: a dolphin as a piñata garden creature, swimming through the air at about the fox's head height — an
// original design, built with the same technique as the fox (/prototype/pretztail) and the tiburón (/prototype/tiburon).
// ?variant=AA (default) | AC — the two kept variants (the user's picks): the real bottlenose in its slate greys with
// the pink-white belly, or in the orca's map in cobalt and cream with fuchsia and marigold rows. Also in the animation
// panel (Variant), which keeps the pick here.
// ?view=side (the left side, whole) · threequarter (from the front-left, a little above) · front (head-on, a little
// under the eye line) · withfox (beside the fox) · face (a close three-quarter of the head)
// ?paper=relief (default) | tiles | strips; ?flaps=1|0; ?knobs=relief:0.6,… (see withKnobs in paper/stripPaper.ts).
// ?clip=swim (default) | idle (hover, a blowhole puff, a chirp) | eat (catches a paper fish) | leap (a breach with a
// spin) — the animation to start with (also picked in the panel).
// ?mesh=simple (default) | full. ?freeze=1 holds a clean rest pose; with ?at=<s> it holds the clip at that time.
// ?cam=x,y,z and ?target=x,y,z override the view's camera.
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import type { VARIANTS } from '~/pinata/prototype/delfin/delfin'
import { DelfinStage } from '~/pinata/prototype/delfin/DelfinStage'

export const Route = createFileRoute('/prototype/delfin')({
  validateSearch: z.object({
    variant: z.enum(['AA', 'AC'] as const satisfies typeof VARIANTS).catch('AA'),
    view: z.enum(['side', 'threequarter', 'front', 'withfox', 'face']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['swim', 'idle', 'eat', 'leap']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    at: z.coerce.number().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Delfín — prototype' }] }),
  ssr: false,
  component: Delfin,
})

function Delfin() {
  const { variant, view, freeze, paper, flaps, knobs, clip, mesh, at, cam, target } = Route.useSearch()
  const navigate = Route.useNavigate()
  // a variant picked in the panel: into the URL (replacing the entry, the other params kept), the page stays mounted
  const onVariant = (v: typeof variant) => void navigate({ search: (prev) => ({ ...prev, variant: v }), replace: true })
  return (
    <DelfinStage
      variant={variant}
      onVariant={onVariant}
      view={view}
      freeze={freeze ?? false}
      paper={paper}
      flaps={flaps}
      mesh={mesh}
      knobs={knobs}
      clip={clip}
      at={at}
      cam={cam}
      target={target}
    />
  )
}
