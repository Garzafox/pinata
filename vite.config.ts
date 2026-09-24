import { defineConfig } from 'vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import { paraglideVitePlugin } from '@inlang/paraglide-js'
import { paraglide } from './paraglide.config.ts'
import { pinataBake } from './scripts/pinata-bake-plugin.ts'

export default defineConfig({
  server: { port: 3000 },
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
