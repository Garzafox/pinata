// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// Garden builder, round 7. Round 1 settled on pieces over voxels, round 2 on the mosaic ground, round 3 added grass,
// shadows, hills and the perf panel (P), rounds 4–5 settled the flat ground on Flecos or Briznas, round 6 the walls on
// soil (Tierra, the default) or cantera, which the player now paints on with a brush (see git log).
// ?flat=B (Briznas) or C (Flecos); without it, Briznas on a desktop and Flecos on a phone (the iPhone benchmark: Flecos
// holds 60 fps throughout, Briznas, ~6× the work per pixel, drops as the phone warms). ?bench=1 runs the benchmark for a phone: a busy garden, the camera orbiting
// it, each setting timed, once with Flecos and once with Briznas, ending on the results to copy.
import { useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { z } from 'zod'
import { BENCH_PHASES, BenchResults, type BenchRow } from '~/pinata/prototype/jardin/bench'
import { Garden } from '~/pinata/prototype/jardin/Garden'
import { isPhone } from '~/pinata/prototype/jardin/quality'
import { Pending } from '~/pinata/prototype/parque/Pending'

const flag = z
  .union([z.boolean(), z.number(), z.string()])
  .transform((v) => v === true || v === 1 || v === '1' || v === 'true')
  .catch(false)

export const Route = createFileRoute('/prototype/jardin')({
  // no default for `flat` here: this also runs on the server, which can't tell a phone (see Jardin)
  validateSearch: z.object({ flat: z.enum(['B', 'C']).optional().catch(undefined), bench: flag }),
  head: () => ({ meta: [{ title: 'Jardín — prototype' }] }),
  ssr: false,
  // the gardener's parts start loading now, while the page builds its world (see preloadOutfit); imported here, not at
  // the top, so the route tree (every page's) doesn't load the vestidor and three with it
  loader: () => void import('~/pinata/prototype/vestidor/fetchAhead').then((m) => m.preloadOutfit()),
  component: Jardin,
  // the "Cargando" line shows within a round trip on a phone, not after the 5–10 s the page's code takes to download;
  // 0 ms: the garden has no loading line of its own, its scene replaces this one, so there's no flash to hold it
  // against
  pendingMs: 0,
  pendingMinMs: 0,
  pendingComponent: () => <Pending what="el jardín" />,
})

/** the benchmark's flat patterns, in the order it runs them */
const BENCH_FLATS = ['C', 'B'] as const

function Jardin() {
  const search = Route.useSearch()
  const { bench } = search
  // the device's own ground unless the URL says otherwise: Flecos on a phone, Briznas on a desktop
  const flat = search.flat ?? (isPhone() ? 'C' : 'B')
  const navigate = useNavigate({ from: Route.fullPath })
  const [rows, setRows] = useState<BenchRow[]>([])
  const [run, setRun] = useState(0)
  if (!bench) return <Garden key={flat} flat={flat} onFlat={(f) => navigate({ search: (prev) => ({ ...prev, flat: f }), replace: true })} />
  const step = rows.length / BENCH_PHASES.length
  const current = BENCH_FLATS[step]
  if (!current)
    return (
      <BenchResults
        rows={rows}
        onAgain={() => {
          setRows([])
          setRun((r) => r + 1)
        }}
      />
    )
  return <Garden key={`${run}-${current}`} flat={current} onFlat={() => {}} bench={{ onDone: (r) => setRows((prev) => [...prev, ...r]) }} />
}
