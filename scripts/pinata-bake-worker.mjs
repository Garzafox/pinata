// PROTOTYPE — one dev-server bake worker (see scripts/pinata-bake-plugin.ts). A build takes seconds of synchronous CPU
// (vaca and jaguar over 20 s), and run on the dev server's own thread it froze every request behind it: the page being
// opened, its modules, other models already cached. Here it runs off that thread, in a Vite of its own with no config
// (as scripts/pinata/bake-static.mjs does), which reads the sources from disk afresh for every build.
// The job names the builder's module and export (and the pack function's): the worker loads those and what they import,
// not the table of every animal's builder, which was 1.9–2.9 s of imports before each build.
import { parentPort, workerData } from 'node:worker_threads'
import { gzipSync } from 'node:zlib'
import { createServer, createServerModuleRunner } from 'vite'

const SRC = '/src/pinata/prototype'

const ready = createServer({
  root: workerData.root,
  configFile: false,
  logLevel: 'silent',
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
})

/** The function `ref` ({ url, export }) names, from the module as it is on disk now. */
async function load(runner, name, ref) {
  const fn = (await runner.import(ref.url))[ref.export]
  if (typeof fn !== 'function') throw new Error(`${name}: ${ref.url} exports no function ${ref.export}`)
  return fn
}

parentPort.on('message', async ({ name, args, build, pack }) => {
  const t0 = performance.now()
  const server = await ready
  const ssr = server.environments.ssr
  // no watcher here: drop every transform so this build runs the files as they are on disk now
  ssr.moduleGraph.invalidateAll()
  const runner = createServerModuleRunner(ssr, { hmr: false, sourcemapInterceptor: false })
  try {
    const { serialize } = await runner.import(`${SRC}/paper/bake.ts`)
    const buildFn = await load(runner, name, build)
    const packFn = pack && (await load(runner, name, pack))
    const t1 = performance.now()
    const built = buildFn(...args)
    const t2 = performance.now()
    // gzipped here, off the server's thread: the server keeps and sends it as is (content-encoding: gzip)
    const bytes = new Uint8Array(gzipSync(serialize(packFn ? packFn(built) : built), { level: 6 }))
    parentPort.postMessage({ bytes, import: t1 - t0, build: t2 - t1, pack: performance.now() - t2 }, [bytes.buffer])
  } catch (err) {
    parentPort.postMessage({ error: err?.stack ?? String(err) })
  } finally {
    await runner.close()
  }
})
