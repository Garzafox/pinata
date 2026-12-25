import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { MeshBasicMaterial } from 'three'
import { type ViteDevServer, createServer } from 'vite'
import type * as Far from '../far.ts'
import type * as Landmarks from '../landmarks.ts'
import type * as Overlap from './overlap.ts'
import type { BuildingInterior } from './types.ts'
import type { BuildingVariant } from '../types.ts'

const root = fileURLToPath(new URL('../../../../..', import.meta.url))
const dir = path.join(root, 'src/pinata/prototype/edificios')

function stubCanvas() {
  const anything: unknown = new Proxy(function () {}, {
    get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'width' ? 10 : k === 'data' ? new Uint8ClampedArray(4) : anything),
    apply: () => anything,
    set: () => true,
  })
  const canvas = () => ({ width: 1, height: 1, getContext: () => anything, addEventListener() {} })
  Object.assign(globalThis, { document: { createElement: canvas }, window: globalThis })
}

let server: ViteDevServer
before(async () => {
  stubCanvas()
  server = await createServer({
    root,
    configFile: false,
    logLevel: 'error',
    appType: 'custom',
    cacheDir: path.join(root, 'node_modules/.vite/overlap-test'),
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    resolve: { tsconfigPaths: true },
  })
})
after(() => server.close())

test('no interior face shares a plane with a face of its exterior', async (t) => {
  const load = <T>(file: string) => server.ssrLoadModule(`/src/pinata/prototype/edificios/${file}`) as Promise<T>
  const { tiesBetween } = await load<typeof Overlap>('interior/overlap.ts')
  const { LANDMARKS } = await load<{ LANDMARKS: Record<string, { variant: () => Promise<BuildingVariant> }> }>('landmarks.ts')
  const keys = readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && readdirSync(path.join(dir, d.name)).includes('interior') && d.name !== 'interior')
    .map((d) => d.name)
  assert.ok(keys.length >= 8, `only ${keys.join(', ')}`)
  for (const key of keys)
    await t.test(key, async () => {
      const exterior = (await LANDMARKS[key]!.variant()).build()
      const interior = (await load<{ default: BuildingInterior }>(`${key}/interior/index.ts`)).default
      const ties = tiesBetween(exterior.meshes, interior.build().meshes, interior.doors ?? [])
      const list = ties.map((e) => `${e.area.toFixed(2)} m² at (${e.at.map((c) => c.toFixed(2)).join(', ')}) facing (${e.normal.map((c) => c.toFixed(1)).join(', ')}), meshes ${e.exterior}/${e.interior}`)
      assert.deepEqual(list, [], `${key}: ${ties.length} tied patches, ${ties.reduce((s, e) => s + e.area, 0).toFixed(1)} m²`)
    })
})

/** the patches that no view reaches, by building and version: where, how large (m²), and what closes them off */
const HIDDEN: Record<string, [x: number, y: number, z: number, area: number, why: string][]> = {
  'chimeneas far': [
    [111.4, 1.8, 237.8, 0.99, "the shell columns' feet, inside the planter top"],
    [201, 6.6, 221.1, 0.18, "the ladder's foot, inside the water tower's base"],
  ],
  'cintermex far': [[-109.1, 0.5, 156.4, 1.45, "the portals' posts, inside the water of their troughs"]],
  'naves near': [
    [-38.1, 7.5, 33.5, 1.36, "the Generadores' pilasters, inside the Mitsubishi hall"],
    [-47.1, 6.3, 24, 0.98, "the Generadores' pilasters, inside the north aisle"],
    [-45.1, 6.3, 44.6, 0.98, "the Generadores' pilasters, inside the south aisle"],
    [-38.1, 5.2, 33.6, 0.2, "the sliding door's track, inside the Mitsubishi's wall"],
  ],
  'casaRosa far': [[34.7, 0.1, -8.9, 1.06, "the apron's edge, under the plaza"]],
  'ninos near': [[-22.6, 6, -17, 0.04, "the pediment's beam ends, inside each other"]],
  'ninos far': [[-21.6, 2.8, -19, 28.06, "the entrance's frame and glass, inside the nave"]],
  'pista far': [
    [18.3, 4.2, -9, 0.49, "the columns' feet, inside the entrance range"],
    [27.8, 5.6, -5.5, 0.13, "a column's foot, inside the entry block"],
  ],
  'grua near': [
    [-0.7, 1.5, -6.2, 0.04, "the legs' feet, inside the sill ties' chords"],
    [0, 13.5, 0, 0.04, "the middle tie's ends, inside the girders' chords"],
  ],
  'grua far': [
    [-4.7, 0.9, -5.7, 1.58, "the sill ties' ends, inside the west trucks"],
    [3.3, 0.9, -6.6, 1.58, "the sill ties' ends, inside the east trucks"],
  ],
}

test('no face of a building shares a plane with another face that the player can see', async (t) => {
  const load = <T>(file: string) => server.ssrLoadModule(`/src/pinata/prototype/edificios/${file}`) as Promise<T>
  const { tiesWithin } = await load<typeof Overlap>('interior/overlap.ts')
  const { buildFar } = await load<typeof Far>('far.ts')
  const { LANDMARKS } = await load<typeof Landmarks>('landmarks.ts')
  for (const [key, def] of Object.entries(LANDMARKS))
    await t.test(key, async () => {
      const near = (await def.variant()).build().meshes
      const far = buildFar(await def.parts(), { roles: await def.roles(), color: await def.farColor() }).geometry
      const seen: string[] = []
      for (const [version, meshes] of [['near', near], ['far', [{ geometry: far, material: new MeshBasicMaterial() }]]] as const)
        for (const e of tiesWithin(meshes)) {
          const hidden = HIDDEN[`${key} ${version}`]?.some(([x, y, z, area]) => Math.hypot(e.at[0] - x, e.at[1] - y, e.at[2] - z) < 0.2 && e.area <= area)
          if (!hidden) seen.push(`${version}: ${e.area.toFixed(2)} m² at (${e.at.map((c) => c.toFixed(1)).join(', ')})`)
        }
      assert.deepEqual(seen, [], `${key}: ${seen.length} tied patches`)
    })
})
