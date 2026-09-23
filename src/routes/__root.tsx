import type { ReactNode } from 'react'
import { HeadContent, Outlet, Scripts, createRootRoute } from '@tanstack/react-router'
import '~/styles/base.css'
import { m } from '~/paraglide/messages.js'
import { getLocale, locales, localizeHref } from '~/paraglide/runtime.js'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: m.meta_title() },
      { name: 'description', content: m.meta_description() },
      { name: 'theme-color', content: '#e4007c' },
      { property: 'og:title', content: 'Gerardo Galán Garzafox' },
      { property: 'og:description', content: m.og_description() },
      { property: 'og:url', content: `https://gggfox.com${localizeHref('/')}` },
      { property: 'og:type', content: 'website' },
      { property: 'og:locale', content: getLocale() === 'es' ? 'es_MX' : 'en_US' },
    ],
    links: [
      { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
      // each language points search engines at the other
      ...locales.map((locale) => ({ rel: 'alternate', hrefLang: locale, href: `https://gggfox.com${localizeHref('/', { locale })}` })),
      { rel: 'alternate', hrefLang: 'x-default', href: 'https://gggfox.com/' },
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
        {m.not_found()} <a href={localizeHref('/')}>{m.go_home()}</a>
      </p>
    </main>
  )
}

function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html lang={getLocale()}>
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
