// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// El león: a male African lion as the king of the piñata garden — an original design, built with the same technique
// as the jaguar (/prototype/jaguar) and the burro (/prototype/burro). Proud and calm; its mane a sculpted hood.
// ?variant=A (default) | B | C — the shape: A 'León real' (the real proportions, a lumpy mane hood) · B 'Leoncito sol'
// (a toy-like young lion, a sunburst ruff of petals) · C 'León de fiesta' (A's body, a mane of ribbon locks); also the
// animation panel's Variant menu. ?palette=A|B|C — the colours, default the variant's (B's shape in C's colours:
// ?variant=B&palette=C).
// ?view=side (profile, facing right) · threequarter (from the front-right, a little above) · front (head-on) · withfox (next to the fox)
//   · face (the head close) · eat (the head down at the meal)
// ?clip=walk (default) | idle | eat | roar — the animation to start with (also picked in the panel); with ?freeze=1 a
// clip holds its key pose (eat: a bite, roar: its peak), or ?at=<s>.
// ?paper=relief (default) | tiles | strips; ?flaps=1|0; ?knobs=relief:0.6,…; ?mesh=simple (default) | full;
// ?freeze=1 holds a clean standing pose for screenshots; ?panel=0 hides the animation panel; ?cam=x,y,z&target=x,y,z.
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { z } from 'zod'
import { LeonStage } from '~/pinata/prototype/leon/LeonStage'

export const Route = createFileRoute('/prototype/leon')({
  validateSearch: z.object({
    variant: z.enum(['A', 'B', 'C']).catch('A'),
    palette: z.enum(['A', 'B', 'C']).optional().catch(undefined),
    view: z.enum(['side', 'threequarter', 'front', 'withfox', 'face', 'eat']).catch('threequarter'),
    freeze: z.coerce.boolean().optional().catch(undefined),
    at: z.coerce.number().optional().catch(undefined),
    paper: z.enum(['tiles', 'relief', 'strips']).catch('relief'),
    flaps: z.coerce.boolean().optional().catch(undefined),
    knobs: z.string().optional().catch(undefined),
    clip: z.enum(['walk', 'idle', 'eat', 'roar']).optional().catch(undefined),
    mesh: z.enum(['simple', 'full']).catch('simple'),
    panel: z.coerce.number().optional().catch(undefined),
    cam: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: 'León — prototype' }] }),
  ssr: false,
  component: Leon,
})

function Leon() {
  const { variant, palette, view, freeze, at, paper, flaps, knobs, clip, mesh, panel, cam, target } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const onVariant = (v: typeof variant) => void navigate({ search: (prev) => ({ ...prev, variant: v }), replace: true })
  return (
    <LeonStage
      view={view}
      variant={variant}
      palette={palette}
      onVariant={onVariant}
      freeze={freeze ?? false}
      at={at}
      paper={paper}
      flaps={flaps}
      knobs={knobs}
      clip={clip}
      mesh={mesh}
      showPanel={panel !== 0}
      cam={cam}
      target={target}
    />
  )
}
