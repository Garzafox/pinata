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
      // The whole site is two static pages; nginx serves them (see Dockerfile).
      prerender: { enabled: true, crawlLinks: false, failOnError: true },
      pages: [{ path: '/' }, { path: '/es/' }],
    }),
    viteReact(),
    pinataBake(),
  ],
})
