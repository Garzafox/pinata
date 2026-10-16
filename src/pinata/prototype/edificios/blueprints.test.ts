// Every landmark blueprint, exterior and interior, must report zero problems from the kit's checkBlueprint. The park's
// builds skip the check (kit/check.ts withoutChecks: it was 85-97% of a near build), so this is where a shared-kit edit
// that breaks another landmark is still caught, besides the stage pages. The blueprints use extensionless imports, so
// they load through Vite, as scripts/parque/check.mjs does.
// usage: node --test src/pinata/prototype/edificios/blueprints.test.ts
import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import path from 'node:path'
import { after, before, describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { type ViteDevServer, createServer } from 'vite'

const root = fileURLToPath(new URL('../../../..', import.meta.url))
const dir = path.join(root, 'src/pinata/prototype/edificios')
/** a loaded blueprint module: the check it exports is checkBlueprint or, for some interiors, checkInterior */
type Blueprint = { PARTS: unknown[]; SPEC: unknown; checkBlueprint?: (parts?: unknown[]) => string[]; checkInterior?: (parts?: unknown[]) => string[] }
type Kit = { checkBlueprint: (parts: unknown[], spec: unknown) => string[]; withoutChecks: <T>(build: () => T) => T }

let server: ViteDevServer
const load = <T>(file: string) => server.ssrLoadModule(file) as Promise<T>

/** the buildings that have an interior/blueprint.ts, found on disk so a rename can't skip them silently */
const interiors = readdirSync(dir, { withFileTypes: true })
  .filter((d) => d.isDirectory() && readdirSync(path.join(dir, d.name), { withFileTypes: true }).some((i) => i.isDirectory() && i.name === 'interior' && readdirSync(path.join(dir, d.name, 'interior')).includes('blueprint.ts')))
  .map((d) => d.name)

before(async () => {
  server = await createServer({
    root,
    configFile: false,
    logLevel: 'error',
    appType: 'custom',
    // keyed by root, so worktrees running side by side never share one
    cacheDir: path.join(root, 'node_modules/.vite/blueprints-test'),
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    resolve: { tsconfigPaths: true },
  })
})
after(() => server.close())

test('every exterior blueprint has no problems', async (t) => {
  const { BUILDINGS } = await load<{ BUILDINGS: readonly string[] }>('/src/pinata/prototype/edificios/types.ts')
  assert.ok(BUILDINGS.length >= 17, `only ${BUILDINGS.length} buildings`)
  // a subtest each, so one broken landmark doesn't hide the others
  for (const key of BUILDINGS)
    await t.test(key, async () => {
      const B = await load<Blueprint>(`/src/pinata/prototype/edificios/${key}/blueprint.ts`)
      assert.ok(B.checkBlueprint, `${key} exports no checkBlueprint`)
      assert.deepEqual(B.checkBlueprint(B.PARTS), [], key)
    })
})

test('every interior blueprint has no problems', async (t) => {
  assert.ok(interiors.length >= 8, `only ${interiors.join(', ')}`)
  for (const key of interiors)
    await t.test(`${key} interior`, async () => {
      const B = await load<Blueprint>(`/src/pinata/prototype/edificios/${key}/interior/blueprint.ts`)
      const check = B.checkInterior ?? B.checkBlueprint
      assert.ok(check, `${key}'s interior exports neither checkInterior nor checkBlueprint`)
      assert.deepEqual(check(), [], `${key} interior`)
    })
})

test('withoutChecks turns the check off for its build only, and leaves nothing stale behind', async () => {
  const K = await load<Kit>('/src/pinata/prototype/edificios/kit/check.ts')
  const H = await load<Blueprint>('/src/pinata/prototype/edificios/horno3/blueprint.ts')
  const dup = [...H.PARTS, H.PARTS[0]]
  const duplicated = (problems: string[]) => problems.some((p) => p.startsWith('id: duplicate'))
  // unchecked first, on an array never checked: a cached [] would hide the duplicate after it
  assert.deepEqual(K.withoutChecks(() => K.checkBlueprint(dup, H.SPEC)), [])
  assert.ok(duplicated(K.checkBlueprint(dup, H.SPEC)))
  // and a checked result cached just above doesn't leak into an unchecked build
  assert.deepEqual(K.withoutChecks(() => K.checkBlueprint(dup, H.SPEC)), [])
})
