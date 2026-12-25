import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { type ViteDevServer, createServer } from 'vite'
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

test('the green roof does not share a plane with the back wall of the Horno 3 entrance', async () => {
  const load = <T>(file: string) => server.ssrLoadModule(`/src/pinata/prototype/edificios/${file}`) as Promise<T>
  const { tiesWithin } = await load<typeof Overlap>('interior/overlap.ts')
  const { LANDMARKS } = await load<{ LANDMARKS: Record<string, { variant: () => Promise<BuildingVariant> }> }>('landmarks.ts')
  const { meshes } = (await LANDMARKS.horno3!.variant()).build()
  const wall = tiesWithin(meshes).filter((e) => Math.abs(e.at[2] - 19) < 0.05 && e.at[0] > -55 && e.at[0] < -19)
  assert.deepEqual(wall.map((e) => `${e.area.toFixed(1)} m² at (${e.at.map((c) => c.toFixed(1)).join(', ')})`), [])
})
