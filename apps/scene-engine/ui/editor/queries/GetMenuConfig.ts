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
    Effect.succeed(({ url }) =>
      Effect.tryPromise({
        try: async (signal) => {
          const response = await fetch(resolveRuntimeUrl(url), { cache: 'no-store', signal })
          if (!response.ok) throw new Error(`Config ${response.status}`)
          const json: unknown = await response.json()
          return json
        },
        catch: (cause) => new MenuConfigUnavailable({ message: cause instanceof Error ? cause.message : 'Unable to load config' }),
      }),
    ),
  )
}
