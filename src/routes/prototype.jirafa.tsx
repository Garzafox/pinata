// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// La jirafa: a giraffe as the tallest creature of the piñata garden — an original design, built with the same technique
// as the fox (/prototype/pretztail), the llama and the venado. Standing with its back sloping down from the withers,
// its long neck leaning forward, tufted ossicones and leaf ears; it browses an acacia branch and splays its fore legs to
// drink. A calf grows into it.
// ?variant=A (default) | B | C — the coat, also picked in the animation panel's Variant menu: A 'Clásica' (caramel
// reticulated patches) · B 'Jirafita' (sunny marigold and honey, a peach face, a pink-and-mint collar) · C 'Fiesta'
// (fuchsia, turquoise and marigold jagged patches on lilac, banded ossicones, collar and cuffs).
// ?stage=adulta (default) | joven | cria — the age, also picked in the panel: the cría a toy-like calf about 0.55 of
// the adult's height, the joven halfway between; each built at its own size.
// ?view=side (profile, facing right) · threequarter · front (head-on) · withfox (next to the fox) · face · mouth
// (close-ups; mouth aims at the eat clip's branch: use it with ?clip=eat&freeze=1&at=<s>); each framed for the stage.
// ?paper=relief (default: the mosaic with per-tile relief normals) | tiles (flat mosaic) | strips — the paper look;
// ?flaps=1|0 — the silhouette flaps and the tassel on/off; ?knobs=relief:0.6,… — look overrides.
// ?clip=walk (default) | idle | eat | drink | grow — the animation to start with (also picked in the panel); grow runs
// cría → joven → adulta with a piñata pop at each swap.
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid); ?wire=1 shows the triangles.
// ?freeze=1 holds a clean standing pose for screenshots; with ?at=<s> it holds the clip at that time instead.
// ?cam=x,y,z and ?target=x,y,z override the view's camera (any angle, for close-ups).
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useCallback } from 'react'
import { z } from 'zod'
import { JirafaStage } from '~/pinata/prototype/jirafa/JirafaStage'

export const Route = createFileRoute('/prototype/jirafa')({
  validateSearch: z.object({
    variant: z.enum(['A', 'B', 'C']).catch('A'),
    stage: z.enum(['cria', 'joven', 'adulta']).catch('adulta'),
    view: z.enum(['side', 'threequarter', 'front', 'withfox', 'face', 'mouth']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'eat', 'drink', 'grow']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    wire: z.coerce.boolean().optional().catch(undefined),
    at: z.coerce.number().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'Jirafa — prototype' }] }),
  ssr: false,
  component: Jirafa,
})

function Jirafa() {
  const { variant, stage, view, freeze, paper, flaps, mesh, wire, knobs, clip, at, cam, target } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  // a coat or a stage picked in the panel: into the URL (replacing the entry, the other params kept), the page stays
  // mounted and swaps the model in the running canvas
  const onCoat = useCallback((v: typeof variant) => void navigate({ search: (prev) => ({ ...prev, variant: v }), replace: true }), [navigate])
  const onStage = useCallback((st: typeof stage) => void navigate({ search: (prev) => ({ ...prev, stage: st }), replace: true }), [navigate])
  return (
    <JirafaStage
      view={view}
      coat={variant}
      onCoat={onCoat}
      stage={stage}
      onStage={onStage}
      freeze={freeze ?? false}
      paper={paper}
      flaps={flaps}
      mesh={mesh}
      wire={wire ?? false}
      knobs={knobs}
      clip={clip}
      at={at}
      cam={cam}
      target={target}
    />
  )
}
