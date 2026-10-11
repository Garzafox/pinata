// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// La araña: a spider as a creature of the piñata garden — two body parts on a narrow waist, eight jointed legs whose
// knees stand above the body, two pedipalps, chelicerae with folding fangs, an eye cluster on a tubercle — built with
// the same technique as the burro (/prototype/burro), its legs rigid hinged pieces standing on the ground by IK.
// ?variant=A (default) | B | C — the shape: A 'Tarántula' (the real Mexican redknee) · B 'Arañita juguete' (a round
//   fuzzy toy) · C 'Argiope' (the garden orb weaver: a huge shield abdomen, long legs in an X); also the animation
//   panel's Shape menu.
// ?palette=A | B | C — the colours, on any shape (default: the shape's own): A redknee black and orange · B pastel
//   lavender, mint and peach · C fiesta fuchsia, marigold and turquoise bands; also the panel's Colours menu. All
//   nine pairings are permanent options.
// ?view=side (profile, facing right) · threequarter (from the front-right, a little above) · front (head-on) · withfox
//   (next to the fox) · face (the head close: eyes, tubercle, chelicerae)
// ?clip=walk (default) | idle | eat | threat — the animation to start with (also picked in the panel).
// ?paper=relief (default) | tiles | strips; ?flaps=1|0; ?knobs=relief:0.6,…; ?mesh=simple (default) | full.
// ?freeze=1 holds a clean standing pose for screenshots; with ?at=<s> it holds the clip at that time instead.
// ?cam=x,y,z&target=x,y,z (or x_y_z) overrides the view's camera (close-ups of the mouth from any side).
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { z } from 'zod'
import { AranaStage } from '~/pinata/prototype/arana/AranaStage'

export const Route = createFileRoute('/prototype/arana')({
  validateSearch: z.object({
    variant: z.enum(['A', 'B', 'C']).catch('A'),
    palette: z.enum(['A', 'B', 'C']).optional().catch(undefined),
    view: z.enum(['side', 'threequarter', 'front', 'withfox', 'face']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    at: z.coerce.number().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'eat', 'threat']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Araña — prototype' }] }),
  ssr: false,
  component: Arana,
})

function Arana() {
  const { variant, palette, view, freeze, at, paper, flaps, knobs, clip, mesh, cam, target } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const onPick = (pick: { variant?: typeof variant; palette?: 'A' | 'B' | 'C' }) =>
    void navigate({ search: (prev) => ({ ...prev, ...pick }), replace: true })
  return (
    <AranaStage
      view={view}
      shape={variant}
      palette={palette ?? variant}
      onPick={onPick}
      freeze={freeze ?? false}
      at={at}
      paper={paper}
      flaps={flaps}
      knobs={knobs}
      clip={clip}
      mesh={mesh}
      cam={cam}
      target={target}
    />
  )
}
