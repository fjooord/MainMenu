/**
 * The page for each route. Every page but the not-found view is lazy: its
 * chunk loads when its route first shows (pages/lazy.ts).
 */
import { View } from '@effect/ui'
import type { Html } from '@effect/ui/html'
import { NotFound } from '../components/NotFound'
import type { AppRoute } from '../routes'
import * as Lazy from './lazy'
import { ServerRedirect } from './redirect/ServerRedirect'

/** What a lazy page shows while its chunk loads (nothing, as the server-rendered pages did), or when it fails. */
const fallback = <M>(h: Html.H<M>) => (result: { readonly _tag: 'Initial' | 'Failure' }) =>
  result._tag === 'Failure' ? h.p.attr('role', 'alert').children('Could not load this page. Reload to try again.') : View.text('')

export const pageFor = <M>(h: Html.H<M>, route: AppRoute) => {
  switch (route._tag) {
    case 'Dashboard':
      return Lazy.DashboardPage(h, { key: 'dashboard', fallback: fallback(h) })
    case 'Upload':
    case 'AssetLibrary':
      return ServerRedirect(h, { key: route._tag })
    case 'NotFound':
      return NotFound(h)
    // TODO(port:F-ROUTE): each page below is ported by its lane and added here.
    default:
      return NotFound(h)
  }
}
