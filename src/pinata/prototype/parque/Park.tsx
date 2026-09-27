// PROTOTYPE — Parque Fundidora, the real park at real scale (docs/superpowers/specs/2026-09-26-fundidora-park-design.md).
// Loads the park's data, then shows it top-down (?map=1) or as the world the gardener walks.
import type { FlatKey } from '../jardin/leafGround'
import { DebugMap } from './DebugMap'
import { useLoaded } from './load'
import s from './Park.module.css'

export function Park({ map }: { flat: FlatKey; map: boolean; bench: boolean }) {
  const loaded = useLoaded()
  if (!loaded) return <p className={s.loading}>Cargando el parque…</p>
  if (map) return <DebugMap park={loaded.park} cover={loaded.cover} />
  return <p className={s.loading}>The park in 3D arrives in the next task: open ?map=1 for its data.</p>
}
