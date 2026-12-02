/**
 * The scene renderer's asset failures, as the app logs them. The renderer
 * (app/_engine/renderer, plain JavaScript that also ships inside exported
 * bundles) draws a placeholder for a layer whose asset failed and calls
 * `onAssetError`. Here each report becomes an AssetLoadFailed tagged error,
 * logged through Effect's logger by one fiber in the caller's scope.
 */
import { Effect, Logger, Queue, Schema } from 'effect'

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
 * Effect's default logger writes every level with console.log, so a browser's
 * Warnings filter hides it. For these warnings the default console logger is
 * swapped for one that writes each level through its own console method
 * (console.warn here). It is a swap, not an extra logger, so the console gets
 * each warning once; every other logger, such as DevTools in dev, still gets it.
 */
const LeveledConsole = Logger.withLeveledConsole(Logger.formatSimple)
const toLeveledConsole = (loggers: ReadonlySet<Logger.Logger<unknown, unknown>>): ReadonlySet<Logger.Logger<unknown, unknown>> =>
  new Set([...loggers].map((logger) => (logger === Logger.defaultLogger ? LeveledConsole : logger)))

/** The layer's name for the log: its asset id, or the layer id when the layer names no asset (a group or a component). */
const assetLabel = (failure: AssetLoadFailed) => failure.asset ?? `(layer ${failure.layerId})`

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
          Effect.logWarning(`[scene-renderer] AssetLoadFailed: ${assetLabel(failure)} did not load; its layer shows a placeholder`, failure).pipe(
            Effect.annotateLogs({
              layer: failure.layerId,
              asset: assetLabel(failure),
              url: failure.url ?? '(none)',
              status: failure.status === null ? '(no HTTP status)' : String(failure.status),
              reason: failure.reason,
            }),
            Effect.updateService(Logger.CurrentLoggers, toLeveledConsole),
          ),
        ),
      ),
    ),
  )
  return (report: AssetFailureReport): void => {
    Queue.offerUnsafe(queue, new AssetLoadFailed(report))
  }
})
