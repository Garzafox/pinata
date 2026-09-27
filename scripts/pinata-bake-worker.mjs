// PROTOTYPE — one dev-server bake worker (see scripts/pinata-bake-plugin.ts). A build takes seconds of synchronous CPU
// (vaca and jaguar over 20 s), and run on the dev server's own thread it froze every request behind it: the page being
// opened, its modules, other models already cached. Here it runs off that thread, in a Vite of its own with no config
// (as scripts/pinata/bake-static.mjs does), which reads the sources from disk afresh for every build.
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

parentPort.on('message', async ({ name, args }) => {
  const server = await ready
  const ssr = server.environments.ssr
  // no watcher here: drop every transform so this build runs the files as they are on disk now
  ssr.moduleGraph.invalidateAll()
  const runner = createServerModuleRunner(ssr, { hmr: false, sourcemapInterceptor: false })
  try {
    const { bakers } = await runner.import(`${SRC}/paper/bakers.ts`)
    const { serialize } = await runner.import(`${SRC}/paper/bake.ts`)
    const baker = bakers[name]
    if (!baker) throw new Error(`unknown baker ${name}`)
    const t0 = performance.now()
    const built = baker.build(...args)
    // gzipped here, off the server's thread: the server keeps and sends it as is (content-encoding: gzip)
    const bytes = new Uint8Array(gzipSync(serialize(baker.pack ? baker.pack(built) : built), { level: 6 }))
    parentPort.postMessage({ bytes, ms: performance.now() - t0 }, [bytes.buffer])
  } catch (err) {
    parentPort.postMessage({ error: err?.stack ?? String(err) })
  } finally {
    await runner.close()
  }
})
