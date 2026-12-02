/**
 * The desktop app's menu commands (File > Export, Deploy, Open Project), from
 * the Electron preload bridge `window.mainMenu.app.onCommand`. In a plain
 * browser the bridge is missing and no command ever comes.
 */
import { Context, Effect, Layer, Queue, Schema, Stream } from 'effect'

export const MainMenuCommand = Schema.Literals(['save-scene', 'export-project', 'deploy-project', 'open-project'])
export type MainMenuCommand = typeof MainMenuCommand.Type

export class MainMenuCommands extends Context.Service<
  MainMenuCommands,
  {
    /** Each menu command the user picks while the stream runs. */
    readonly commands: Stream.Stream<MainMenuCommand>
  }
>()('scene-engine/MainMenuCommands') {
  static readonly layer = Layer.succeed(this, {
    commands: Stream.callback<MainMenuCommand>((queue) => {
      const bridge = typeof window === 'undefined' ? undefined : window.mainMenu?.app
      if (!bridge?.onCommand) return Effect.void
      return Effect.acquireRelease(
        Effect.sync(() => bridge.onCommand((event) => Queue.offerUnsafe(queue, event.command))),
        (unsubscribe) => Effect.sync(unsubscribe),
      )
    }),
  })
}
