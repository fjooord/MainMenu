/**
 * The Electron preload bridge (window.mainMenu) as a service. The desktop menu
 * and the Scene Agent panel use it. In a plain browser there is no bridge:
 * `hasCommands` and `hasAgent` are false, the streams never emit, and each
 * call fails with BridgeUnavailable.
 */
import { Context, Effect, Layer, Queue, Schema, Stream } from 'effect'
import type { MainMenuAgentPromptRequest, MainMenuBridge } from '../../desktop/types/main-menu'
import { AgentState, MenuCommand } from '../editor/domain/agent'

/** The bridge is missing, or a bridge call failed. */
export class BridgeUnavailable extends Schema.TaggedError<BridgeUnavailable>()('BridgeUnavailable', {
  message: Schema.String,
}) {}

const decodeState = Schema.decodeUnknownEffect(AgentState)
const decodeCommand = Schema.decodeUnknownOption(MenuCommand)
const decodeStateOption = Schema.decodeUnknownOption(AgentState)

const call = (bridge: MainMenuBridge | undefined, run: (agent: MainMenuBridge['agent']) => Promise<unknown>) =>
  bridge
    ? Effect.tryPromise({
        try: () => run(bridge.agent),
        catch: (cause) => new BridgeUnavailable({ message: cause instanceof Error ? cause.message : String(cause) }),
      }).pipe(
        Effect.flatMap(decodeState),
        Effect.mapError((error) => (error instanceof BridgeUnavailable ? error : new BridgeUnavailable({ message: error.message }))),
      )
    : Effect.fail(new BridgeUnavailable({ message: 'No desktop bridge' }))

export class DesktopBridge extends Context.Service<
  DesktopBridge,
  {
    readonly hasCommands: boolean
    readonly hasAgent: boolean
    /** Each command the desktop menu sends, such as save-scene. */
    readonly commands: Stream.Stream<MenuCommand>
    /** Each agent state the bridge publishes. */
    readonly agentStates: Stream.Stream<AgentState>
    readonly getState: Effect.Effect<AgentState, BridgeUnavailable>
    readonly sendMessage: (request: MainMenuAgentPromptRequest) => Effect.Effect<AgentState, BridgeUnavailable>
    readonly abort: Effect.Effect<AgentState, BridgeUnavailable>
    readonly reset: Effect.Effect<AgentState, BridgeUnavailable>
  }
>()('scene-engine/DesktopBridge') {
  static readonly layer = Layer.sync(this, () => {
    const bridge = window.mainMenu
    const onCommand = bridge?.app?.onCommand
    const agent = bridge?.agent
    return {
      hasCommands: onCommand !== undefined,
      hasAgent: agent !== undefined,
      commands: onCommand
        ? Stream.callback<MenuCommand>((queue) =>
            Effect.acquireRelease(
              Effect.sync(() =>
                onCommand((event) => {
                  const command = decodeCommand(event.command)
                  if (command._tag === 'Some') Queue.offerUnsafe(queue, command.value)
                }),
              ),
              (unsubscribe) => Effect.sync(unsubscribe),
            ),
          )
        : Stream.never,
      agentStates: agent
        ? Stream.callback<AgentState>((queue) =>
            Effect.acquireRelease(
              Effect.sync(() =>
                agent.onEvent((event) => {
                  const state = event.type === 'state' ? decodeStateOption(event.state) : undefined
                  if (state?._tag === 'Some') Queue.offerUnsafe(queue, state.value)
                }),
              ),
              (unsubscribe) => Effect.sync(unsubscribe),
            ),
          )
        : Stream.never,
      getState: call(bridge, (a) => a.getState()),
      sendMessage: (request) => call(bridge, (a) => a.sendMessage(request)),
      abort: call(bridge, (a) => a.abort()),
      reset: call(bridge, (a) => a.reset()),
    }
  })
}
