// PROTOTYPE — the stage's views of each building (./Edificios.tsx: 1 at the base, 2 across the plaza, 3 from the garden,
// 4 a drone overhead), each building's own, from its info.ts: the stage reads them here, by key, and never imports a
// building's folder itself.
import { CAMERAS as ARENA } from './arena/info'
import { CAMERAS as ARTES } from './artes/info'
import { CAMERAS as AUDITORIO } from './auditorio/info'
import { CAMERAS as CHIMENEAS } from './chimeneas/info'
import { CAMERAS as CINTERMEX } from './cintermex/info'
import { CAMERAS as HORNO3 } from './horno3/info'
import { CAMERAS as NAVE_LEWIS } from './naveLewis/info'
import { CAMERAS as PAPALOTE } from './papalote/info'
import { CAMERAS as PRIETO } from './prieto/info'
import { CAMERAS as NAVES } from './naves/info'
import { CAMERAS as CASA_ROSA } from './casaRosa/info'
import { CAMERAS as NINOS } from './ninos/info'
import { CAMERAS as PISTA } from './pista/info'
import { CAMERAS as OFICINAS } from './oficinas/info'
import { CAMERAS as SALON } from './salon/info'
import { CAMERAS as GRUA } from './grua/info'
import { CAMERAS as ACCESOS } from './accesos/info'
import type { BuildingKey, StageViews } from './types'

export const STAGE_VIEWS: Record<BuildingKey, StageViews> = {
  horno3: HORNO3,
  naveLewis: NAVE_LEWIS,
  arena: ARENA,
  chimeneas: CHIMENEAS,
  cintermex: CINTERMEX,
  auditorio: AUDITORIO,
  artes: ARTES,
  papalote: PAPALOTE,
  prieto: PRIETO,
  naves: NAVES,
  casaRosa: CASA_ROSA,
  ninos: NINOS,
  pista: PISTA,
  oficinas: OFICINAS,
  salon: SALON,
  grua: GRUA,
  accesos: ACCESOS,
}
