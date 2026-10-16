// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// Parque Fundidora: the gardener walks out of the garden into the real park at real scale, laid out from OpenStreetMap
// and the satellite (docs/superpowers/specs/2026-09-26-fundidora-park-design.md).
// ?map=1 the park's data from above · ?flat=B (Briznas) or C (Flecos): the lawn's paper, by default Briznas on a desktop
// and Flecos on a phone, as in the jardín · ?bench=1 a timed meadow, walk and fly-over for phones · ?trees=C the trees
// as crepe pompoms (C) instead of the garden's crepe fringe (A) ·
// ?lod=meshes the far trees as the old mesh levels instead of impostors · ?time=18.5 the hour it starts at (0–24, noon by
// default; ?bench=1 runs at noon unless ?time= says otherwise) · ?speed=2 the gardener's pace (0.5–10×, 1 by default); both only the starting
// values of the page's sliders · ?look=A|B|C the ground's look (its paths, plazas, avenues and water; A by default) ·
// ?bulbs=B the multicolour lanterns on the string-lit trees (C, the warm glowing crowns, by default) ·
// ?fauna=1 the wild piñatas (conejos, gallos, venados) and their debug panel · ?brain=fsm their state-machine brain
// instead of utility scoring.
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { isPhone } from '~/pinata/prototype/jardin/quality'
import { Park } from '~/pinata/prototype/parque/Park'
import { Pending } from '~/pinata/prototype/parque/Pending'

const flag = z
  .union([z.boolean(), z.number(), z.string()])
  .transform((v) => v === true || v === 1 || v === '1' || v === 'true')
  .catch(false)

export const Route = createFileRoute('/prototype/parque')({
  // no default for `flat` here: this also runs on the server, which can't tell a phone
  validateSearch: z.object({
    flat: z.enum(['B', 'C']).optional().catch(undefined),
    map: flag,
    bench: flag,
    trees: z.enum(['A', 'C']).catch('A'),
    lod: z.enum(['impostors', 'meshes']).catch('impostors'),
    time: z.coerce.number().min(0).max(24).catch(12),
    speed: z.coerce.number().min(0.5).max(10).catch(1),
    look: z.enum(['A', 'B', 'C']).catch('A'),
    bulbs: z.enum(['C', 'B']).catch('C'),
    fauna: flag,
    brain: z.enum(['utility', 'fsm']).catch('utility'),
  }),
  head: () => ({ meta: [{ title: 'Parque Fundidora — prototype' }] }),
  ssr: false,
  // the gardener's parts start loading now, while the page builds its world (see preloadOutfit); imported here, not at
  // the top, so the route tree (every page's) doesn't load the vestidor and three with it
  loader: () => void import('~/pinata/prototype/vestidor/fetchAhead').then((m) => m.preloadOutfit()),
  component: Parque,
  // the "Cargando" line shows within a round trip on a phone, not after the 5–10 s the page's code takes to download;
  // 0 ms because the page's own loading line follows in the same place, so there's no flash to guard against
  pendingMs: 0,
  pendingMinMs: 0,
  pendingComponent: () => <Pending what="el parque" />,
})

function Parque() {
  const { flat, map, bench, trees, lod, time, speed, look, bulbs, fauna, brain } = Route.useSearch()
  return <Park flat={flat ?? (isPhone() ? 'C' : 'B')} map={map} bench={bench} trees={trees} lod={lod} time={time} speed={speed} look={look} bulbs={bulbs} fauna={fauna} brain={brain} />
}
