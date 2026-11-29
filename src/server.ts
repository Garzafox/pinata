import handler from '@tanstack/react-start/server-entry'
import { languageRedirect, markSeen } from './language-redirect.ts'
import { paraglideMiddleware } from './paraglide/server.js'

// paraglideMiddleware makes the request's locale available while rendering.
// TanStack Router does the /es URL rewriting itself (see router.tsx), so the
// original request is passed through; handing it the de-localized one would loop.
// languageRedirect sends a first visit to "/es" when the browser prefers Spanish.
export default {
  async fetch(req: Request): Promise<Response> {
    const redirect = languageRedirect(req)
    if (redirect) return redirect
    const res = await paraglideMiddleware(req, () => handler.fetch(req))
    return markSeen(req, res)
  },
}
