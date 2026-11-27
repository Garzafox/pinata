import type { ServerResponse } from 'node:http'
import { createGzip, type Gzip } from 'node:zlib'
import { mergeConfig, type Plugin } from 'vite'
import base from './vite.config.ts'

// The dev server `pnpm test:phoneLAN` starts (scripts/phone-lan.mjs): the same config as the others plus what a phone
// needs. A phone fetches every module over the Wi-Fi, a park load is ~800 requests and 60 MB, source maps inline, and
// Vite sends them as they are. So this server gzips what it sends and transforms the park's heaviest modules from its
// start, not on the phone's first load. It is a file of its own because an edit to vite.config.ts restarts every dev
// server sharing the checkout; the --port argument still gives it its own deps cache (see there).

// what is worth compressing; the bake endpoint's octet-stream is gzip already, images and fonts don't shrink
const TEXT = /^(?:text\/(?:html|css|javascript|plain)|application\/(?:javascript|json|wasm|manifest\+json)|image\/svg\+xml)\b/i

/** Gzips JS, CSS, HTML, JSON, SVG and wasm responses for clients that accept it, ahead of Vite's own middlewares. */
function gzipDev(): Plugin {
  return {
    name: 'phone-gzip',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.method !== 'HEAD' && /\bgzip\b/.test(String(req.headers['accept-encoding'] ?? ''))) compress(res)
        next()
      })
    },
  }
}

/** Patches `res` so that its first writeHead, write or end decides: compress the response, or leave it as it was. */
function compress(res: ServerResponse) {
  const { writeHead, write, end } = res as unknown as Record<'writeHead' | 'write' | 'end', (...args: unknown[]) => unknown>
  let decided = false
  let gz: Gzip | null = null

  const decide = () => {
    decided = true
    const status = res.statusCode
    const type = String(res.getHeader('content-type') ?? '')
    // no body (1xx, 204, 304), already encoded, or not text: untouched
    if (status < 200 || status === 204 || status === 304 || res.getHeader('content-encoding') || !TEXT.test(type)) return
    res.removeHeader('content-length') // the size changes; the body goes out chunked
    res.setHeader('content-encoding', 'gzip')
    const vary = String(res.getHeader('vary') ?? '')
    if (!/\baccept-encoding\b|\*/i.test(vary)) res.setHeader('vary', vary ? `${vary}, accept-encoding` : 'accept-encoding')
    gz = createGzip({ level: 6 })
    gz.on('data', (chunk: Buffer) => void write.call(res, chunk))
    gz.on('end', () => void end.call(res))
  }

  // writeHead(status, [message], [headers]): the headers it carries join the response's own first, so decide() sees all
  res.writeHead = function (this: ServerResponse, status: number, ...rest: unknown[]) {
    const given = rest.find((a) => a && typeof a === 'object') as Record<string, unknown> | unknown[] | undefined
    if (given) {
      const pairs: [string, unknown][] = !Array.isArray(given)
        ? Object.entries(given)
        : Array.isArray(given[0])
          ? (given as [string, unknown][])
          : Array.from({ length: given.length >> 1 }, (_, i) => [given[2 * i] as string, given[2 * i + 1]])
      for (const [k, v] of pairs) this.setHeader(k, v as string | number | string[])
    }
    this.statusCode = status
    if (!decided) decide()
    return typeof rest[0] === 'string' ? writeHead.call(this, status, rest[0]) : writeHead.call(this, status)
  } as unknown as typeof res.writeHead

  res.write = function (this: ServerResponse, chunk: string | Uint8Array, ...rest: unknown[]) {
    if (!decided) decide()
    if (!gz) return write.call(this, chunk, ...rest) as boolean
    const cb = rest.find((a) => typeof a === 'function') as (() => void) | undefined
    gz.write(chunk, typeof rest[0] === 'string' ? (rest[0] as BufferEncoding) : 'utf8', cb)
    gz.flush() // streamed SSR HTML must reach the browser as it is written, not when zlib's buffer fills
    return true
  } as typeof res.write

  res.end = function (this: ServerResponse, chunk?: unknown, ...rest: unknown[]) {
    if (!decided) decide()
    if (!gz) return end.call(this, chunk, ...rest) as ServerResponse
    const cb = [chunk, ...rest].find((a) => typeof a === 'function') as (() => void) | undefined
    if (cb) this.once('finish', cb)
    if (chunk != null && typeof chunk !== 'function') gz.write(chunk as string, typeof rest[0] === 'string' ? (rest[0] as BufferEncoding) : 'utf8')
    gz.end()
    return this
  } as typeof res.end
}

export default mergeConfig(base, {
  plugins: [gzipDev()],
  server: {
    // the park's heaviest modules, from a load of /prototype/parque on this config (its largest transformed URLs)
    warmup: {
      clientFiles: [
        './src/pinata/prototype/parque/Park.tsx',
        './src/pinata/prototype/paper/bakers.ts',
        './src/pinata/prototype/edificios/landmarks.ts',
      ],
    },
  },
})
