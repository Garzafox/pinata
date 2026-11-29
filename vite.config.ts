import { defineConfig } from 'vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import { paraglideVitePlugin } from '@inlang/paraglide-js'
import { paraglide } from './paraglide.config.ts'
import { pinataBake } from './scripts/pinata-bake-plugin.ts'

// Several dev servers run from one checkout (`pnpm dev` on :3000, `pnpm animales` on :3003). An edit to this config or
// its plugins restarts them all at once, and with one shared deps cache one wiped the other's pre-bundled deps (every
// page on the other failed with 504 Outdated Optimize Dep). So each port keeps its own.
const portArg = process.argv.indexOf('--port')
const port = portArg >= 0 ? process.argv[portArg + 1] : 'default'

export default defineConfig({
  server: { port: 3000 },
  cacheDir: `node_modules/.vite/${port}`,
  resolve: { tsconfigPaths: true },
  plugins: [
    paraglideVitePlugin(paraglide),
    tanstackStart({
      // The whole site is eight static pages (home, privacy notice and two case studies, in two languages); nginx serves them (see Dockerfile). Auto-discovery defaults to true and
      // prerendered every static route too, prototypes included (without their baked models), so only `pages` counts.
      prerender: { enabled: true, crawlLinks: false, failOnError: true, autoStaticPathsDiscovery: false },
      pages: [
        { path: '/' },
        { path: '/es/' },
        { path: '/privacy/' },
        { path: '/es/privacy/' },
        { path: '/work/xuntas/' },
        { path: '/es/work/xuntas/' },
        { path: '/work/estivo/' },
        { path: '/es/work/estivo/' },
      ],
      // Route CSS goes into the prerendered HTML as <style>: one round trip less before first paint. Experimental in
      // start-plugin-core, and build-only, so the dev servers are unaffected.
      server: { build: { inlineCss: true } },
      // Production is the two site pages; the prototypes stay on the dev servers. With the route tree whole, every
      // prototype route's validateSearch, zod and builder constants land in the entry graph of the home page (98 chunks,
      // 849 KB gz before hydration), so the Dockerfile sets SITE_ONLY and the generator skips `prototype.*` and
      // `redesign.*` files. Never set it in the shared checkout: the generator rewrites src/routeTree.gen.ts and every prototype page on the dev
      // servers then 404s.
      router: { routeFileIgnorePattern: process.env.SITE_ONLY ? '^(prototype|redesign)\\.' : undefined },
    }),
    viteReact(),
    pinataBake(),
  ],
})
