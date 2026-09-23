import type { ReactNode } from 'react'
import { HeadContent, Outlet, Scripts, createRootRoute } from '@tanstack/react-router'
import '~/styles/base.css'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'Gerardo Galán Garzafox — Forward deployed engineer' },
      {
        name: 'description',
        content:
          'Forward deployed engineer in Monterrey, México. I write the software that stops people from clicking through the same portal every day, and build products end to end in TypeScript and Rust.',
      },
      { name: 'theme-color', content: '#e4007c' },
      { property: 'og:title', content: 'Gerardo Galán Garzafox' },
      { property: 'og:description', content: 'Forward deployed engineer in Monterrey, México.' },
      { property: 'og:url', content: 'https://gggfox.com' },
      { property: 'og:type', content: 'website' },
    ],
    links: [
      { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
      { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
      { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossOrigin: 'anonymous' },
    ],
  }),
  shellComponent: RootDocument,
  component: Outlet,
  notFoundComponent: NotFound,
})

function NotFound() {
  return (
    <main style={{ padding: 32, fontFamily: 'system-ui' }}>
      <p>
        This page doesn’t exist. <a href="/">Go to the home page</a>
      </p>
    </main>
  )
}

function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  )
}
