/**
 * The scene renderer's asset failures, as the app logs them. The renderer
 * (app/_engine/renderer, plain JavaScript that also ships inside exported
 * bundles) draws a placeholder for a layer whose asset failed and calls
 * `onAssetError`. Here each report becomes an AssetLoadFailed tagged error,
 * logged through Effect's logger by one fiber in the caller's scope.
 */
import { Effect, Queue, Schema } from 'effect'

/** One layer's asset did not load, so the stage shows a placeholder for it. */
export class AssetLoadFailed extends Schema.TaggedError<AssetLoadFailed>()('AssetLoadFailed', {
  layerId: Schema.String,
  asset: Schema.NullOr(Schema.String),
  url: Schema.NullOr(Schema.String),
  status: Schema.NullOr(Schema.Number),
  reason: Schema.String,
}) {}

/** What the renderer passes to `onAssetError`. */
export type AssetFailureReport = ConstructorParameters<typeof AssetLoadFailed>[0]

/**
 * Starts logging asset failures for the current scope and returns the
 * `onAssetError` callback for renderScene. The callback only queues the
 * report; the logging fiber stops with the scope.
 */
export const logAssetFailures = Effect.fnUntraced(function* () {
  const queue = yield* Queue.unbounded<AssetLoadFailed>()
  yield* Effect.forkScoped(
    Effect.forever(
      Queue.take(queue).pipe(
        Effect.flatMap((failure) =>
          Effect.logWarning('[scene-renderer] an asset failed to load; its layer shows a placeholder', failure).pipe(
            Effect.annotateLogs({ asset: failure.asset ?? '', url: failure.url ?? '', status: String(failure.status ?? ''), reason: failure.reason }),
          ),
        ),
      ),
    ),
  )
  return (report: AssetFailureReport): void => {
    Queue.offerUnsafe(queue, new AssetLoadFailed(report))
  }
})
