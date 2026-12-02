/**
 * /upload and /asset-library: the server redirects them to the default
 * project's page. A click inside the app reaches this page through the
 * router, so it loads the URL again from the server, which answers the 307.
 */
import { Command, Component, View } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Effect, Schema } from 'effect'

/** Loads the current URL from the server, in place of this history entry. */
export class ReloadFromServer extends Command.Service<ReloadFromServer>()('scene-engine/ReloadFromServer', {
  args: {},
  success: Component.Noop,
}) {
  static readonly layer = this.toLayer(() =>
    Effect.sync(() => {
      window.location.replace(window.location.href)
      return Component.noop
    }),
  )
}

/** The page without its Layer, for a test. */
export const ServerRedirectNoDeps = Html.component({ name: 'ServerRedirect', model: Schema.Null, message: Schema.Never }).make({
  init: ($) => $.set(null).run(ReloadFromServer.make({})),
  update: {},
  view: () => View.text(''),
})

export const ServerRedirect = ServerRedirectNoDeps.pipe(Component.provide(ReloadFromServer.layer))
