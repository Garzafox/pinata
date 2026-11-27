import { Suspense, lazy, type ReactNode } from 'react'
import { HeadContent, Outlet, Scripts, createRootRoute, useRouterState } from '@tanstack/react-router'
// self-hosted: no render-blocking request to Google Fonts
import '@fontsource/alfa-slab-one/latin-400.css'
import '@fontsource/karla/latin-400.css'
import '@fontsource/karla/latin-500.css'
import '@fontsource/karla/latin-700.css'
import '~/styles/base.css'
import { m } from '~/paraglide/messages.js'
import { getLocale, locales, localizeHref } from '~/paraglide/runtime.js'
import { person } from '~/content/profile'
import { ogImage, origin, pageUrl, personSchema } from '~/content/site'
import { umami } from '~/analytics'

const preload = (href: string) => ({ rel: 'preload', as: 'font', type: 'font/woff2', href, crossOrigin: 'anonymous' as const })

export const Route = createRootRoute({
  // `matches` gives the page's path without the locale prefix, so each page gets its own canonical URL. The router
  // drops the trailing slash, but nginx serves each page at the path with the slash.
  head: ({ matches }) => headFor((matches.at(-1)?.pathname ?? '/').replace(/\/?$/, '/')),
  shellComponent: RootDocument,
  component: RootLayout,
  notFoundComponent: NotFound,
})

const headFor = (path: string) => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: m.meta_title() },
      { name: 'description', content: m.meta_description() },
      { name: 'author', content: person.name },
      { name: 'theme-color', content: '#1a3fb0' },
      { property: 'og:site_name', content: person.name },
      { property: 'og:title', content: m.meta_title() },
      { property: 'og:description', content: m.og_description() },
      { property: 'og:url', content: pageUrl(path) },
      { property: 'og:type', content: 'profile' },
      { property: 'profile:first_name', content: 'Gerardo' },
      { property: 'profile:last_name', content: 'Galán Garzafox' },
      { property: 'profile:username', content: person.handle },
      { property: 'og:locale', content: getLocale() === 'es' ? 'es_MX' : 'en_US' },
      { property: 'og:locale:alternate', content: getLocale() === 'es' ? 'en_US' : 'es_MX' },
      { property: 'og:image', content: ogImage.href },
      { property: 'og:image:width', content: String(ogImage.width) },
      { property: 'og:image:height', content: String(ogImage.height) },
      { property: 'og:image:alt', content: m.og_image_alt() },
      { name: 'twitter:card', content: 'summary_large_image' },
      { name: 'twitter:title', content: m.meta_title() },
      { name: 'twitter:description', content: m.og_description() },
      { name: 'twitter:image', content: ogImage.href },
      { name: 'twitter:image:alt', content: m.og_image_alt() },
      { 'script:ld+json': personSchema() },
    ],
    links: [
      { rel: 'canonical', href: pageUrl(path) },
      // each language points search engines at the other
      ...locales.map((locale) => ({ rel: 'alternate', hrefLang: locale, href: `${origin}${localizeHref(path, { locale })}` })),
      { rel: 'alternate', hrefLang: 'x-default', href: `${origin}${localizeHref(path, { locale: 'en' })}` },
      // the display and body face of the site (src/site/fonts.css)
      preload('/site/fonts/afacad-flux-latin.woff2'),
      { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
      { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/favicon-32.png' },
      { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
      { rel: 'manifest', href: '/site.webmanifest' },
    ],
    // analytics only in production builds; data-domains also skips preview deploys
    scripts: import.meta.env.PROD
      ? [{ src: umami.src, defer: true, 'data-website-id': umami.websiteId, 'data-domains': umami.domains }]
      : [],
})

// the prototypes' nav drawer (src/pinata/prototype/nav), loaded only on /prototype pages; the hub at /prototype is the
// same list as a page, so it has none. Mounted here rather than in a /prototype layout route, which would retype every
// prototype page's search params.
const ProtoNav = lazy(() => import('~/pinata/prototype/nav/ProtoNav').then((m) => ({ default: m.ProtoNav })))

function RootLayout() {
  const proto = useRouterState({ select: (st) => /^\/prototype\/[^/]/.test(st.location.pathname) })
  return (
    <>
      <Outlet />
      {proto && (
        <Suspense fallback={null}>
          <ProtoNav />
        </Suspense>
      )}
    </>
  )
}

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
