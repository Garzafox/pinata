import { Suspense, lazy, type ReactNode } from 'react'
import { HeadContent, Outlet, Scripts, createRootRoute, useRouterState } from '@tanstack/react-router'
import '~/styles/base.css'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'Piñata' },
    ],
  }),
  shellComponent: RootDocument,
  component: RootLayout,
  notFoundComponent: NotFound,
})

// The nav drawer loads only on /prototype pages. The hub at /prototype shows the same list as a page, so it has no drawer.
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
        Page not found. <a href="/prototype">Go to the list of pages.</a>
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
