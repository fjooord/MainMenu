/**
 * The IPC handler table. Each invoke handler is an Effect: a channel with a
 * payload decodes it with its Schema first. The runner passed to
 * registerIpcHandlers is the only code that turns a failure into what Electron
 * expects: a rejected invoke whose Error message says why.
 *
 * Electron comes in only as types, so `bun test` runs this module headless.
 */
import type { IpcMain } from 'electron'
import { Cause, Data, Effect, Exit, Schema } from 'effect'
import type { MainMenuAgentState, MainMenuAppInfo } from '../types/main-menu.js'
import { MainMenuAgentPromptRequest } from './ipc-schema.mjs'
import type { PiAgentService } from './pi-agent/service.mjs'

export const IpcChannel = {
  getInfo: 'main-menu:app:get-info',
  agentGetState: 'main-menu:agent:get-state',
  agentSendMessage: 'main-menu:agent:send-message',
  agentAbort: 'main-menu:agent:abort',
  agentReset: 'main-menu:agent:reset',
} as const

/** An invoke payload that does not match its Schema. */
export class IpcPayloadInvalid extends Data.TaggedError('IpcPayloadInvalid')<{
  readonly channel: string
  readonly message: string
}> {}

export interface IpcServices {
  readonly appInfo: Effect.Effect<MainMenuAppInfo>
  readonly agent: Effect.Effect<PiAgentService>
}

/** Runs one invoke handler. A failure becomes a rejection with an Error. */
export type IpcRunner = <A>(effect: Effect.Effect<A, { readonly message: string }>) => Promise<A>

const decodePromptRequest = Schema.decodeUnknownEffect(MainMenuAgentPromptRequest)

const sendMessage = (services: IpcServices, payload: unknown): Effect.Effect<MainMenuAgentState, IpcPayloadInvalid> =>
  Effect.gen(function* () {
    const request = yield* decodePromptRequest(payload).pipe(
      Effect.mapError(
        (error) =>
          new IpcPayloadInvalid({
            channel: IpcChannel.agentSendMessage,
            message: `${IpcChannel.agentSendMessage}: bad payload: ${error.message}`,
          }),
      ),
    )
    const agent = yield* services.agent
    return yield* agent.sendMessage(request)
  })

export function registerIpcHandlers(ipcMain: Pick<IpcMain, 'handle'>, services: IpcServices, run: IpcRunner): void {
  ipcMain.handle(IpcChannel.getInfo, () => run(services.appInfo))
  ipcMain.handle(IpcChannel.agentGetState, () => run(Effect.flatMap(services.agent, (agent) => agent.getState)))
  ipcMain.handle(IpcChannel.agentSendMessage, (_event, payload: unknown) => run(sendMessage(services, payload)))
  ipcMain.handle(IpcChannel.agentAbort, () => run(Effect.flatMap(services.agent, (agent) => agent.abort)))
  ipcMain.handle(IpcChannel.agentReset, () => run(Effect.flatMap(services.agent, (agent) => agent.reset)))
}

/** The message of a failed handler, as the window sees it. */
export function failureMessage(cause: Cause.Cause<unknown>): string {
  const error = Cause.squash(cause)
  return error instanceof Error ? error.message : Cause.pretty(cause)
}

/** Builds an IpcRunner on a runtime's runPromiseExit. */
export function ipcRunner(
  runPromiseExit: <A, E>(effect: Effect.Effect<A, E>) => Promise<Exit.Exit<A, unknown>>,
): IpcRunner {
  return (effect) =>
    runPromiseExit(effect).then((exit) =>
      Exit.isSuccess(exit) ? exit.value : Promise.reject(new Error(failureMessage(exit.cause))),
    )
}
