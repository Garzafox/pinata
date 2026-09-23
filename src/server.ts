import handler from '@tanstack/react-start/server-entry'
import { paraglideMiddleware } from './paraglide/server.js'

// paraglideMiddleware makes the request's locale available while rendering.
// TanStack Router does the /es URL rewriting itself (see router.tsx), so the
// original request is passed through; handing it the de-localized one would loop.
export default {
  fetch(req: Request): Promise<Response> {
    return paraglideMiddleware(req, () => handler.fetch(req))
  },
}
