import { Query } from '@effect/ui'
import { Effect, Schema } from 'effect'
import { resolveRuntimeUrl } from '@/renderer/runtime-url'

/** The menu config file could not be read. */
export class MenuConfigUnavailable extends Schema.TaggedError<MenuConfigUnavailable>()('MenuConfigUnavailable', { message: Schema.String }) {}

/** A main-menu-system config file, as JSON. The editor reads its shape itself. */
export class GetMenuConfig extends Query.Service<GetMenuConfig>()('scene-engine/editor/GetMenuConfig', {
  args: { url: Schema.String },
  success: Schema.Unknown,
  error: MenuConfigUnavailable,
  // The old editor read with no-store.
  staleTime: '0 seconds',
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      return ({ url }: { readonly url: string }) =>
        Effect.gen(function* () {
        const failed = (cause: unknown) => new MenuConfigUnavailable({ message: cause instanceof Error ? cause.message : 'Unable to load config' })
        const response = yield* Effect.tryPromise({ try: (signal) => fetch(resolveRuntimeUrl(url), { cache: 'no-store', signal }), catch: failed })
        if (!response.ok) return yield* new MenuConfigUnavailable({ message: `Config ${response.status}` })
        const json: unknown = yield* Effect.tryPromise({ try: () => response.json(), catch: failed })
        return json
      })
    }),
  )
}
