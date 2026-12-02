import { describe, expect, test } from 'bun:test'
import { Effect } from 'effect'
import { IpcChannel, ipcRunner, registerIpcHandlers } from '../main/ipc.mjs'
import { AgentAbortFailed, type PiAgentService } from '../main/pi-agent/service.mjs'
import type { MainMenuAgentPromptRequest, MainMenuAgentState, MainMenuAppInfo } from '../types/main-menu.js'

type Handler = (event: unknown, ...args: Array<unknown>) => unknown

const state = (status: MainMenuAgentState['status'], error: string | null = null): MainMenuAgentState => ({
  status,
  messages: [],
  modelId: 'openai-codex/gpt-5.5',
  thinkingLevel: 'medium',
  cwd: '/work',
  sessionId: null,
  sessionFile: null,
  activeTool: null,
  error,
})

const info: MainMenuAppInfo = {
  productName: 'Main Menu',
  version: '1.0.0',
  platform: 'darwin',
  packaged: false,
  workspacePath: '/work',
  rendererUrl: 'http://localhost:3000/editor',
}

const goodRequest = {
  message: 'Make the title red',
  context: {
    projectId: 'codecaine',
    sceneId: 'title',
    selectedPath: null,
    selectedId: null,
    selectedName: null,
    selectedType: null,
    selectedAsset: null,
  },
  thinkingLevel: 'high',
}

function setup(options: { abortFails?: boolean } = {}) {
  const handlers = new Map<string, Handler>()
  const sent: Array<MainMenuAgentPromptRequest> = []
  const agent: PiAgentService = {
    getState: Effect.succeed(state('idle')),
    sendMessage: (request) =>
      Effect.sync(() => {
        sent.push(request)
        return state('running')
      }),
    abort: options.abortFails
      ? Effect.fail(new AgentAbortFailed({ message: 'session gone', cause: null }))
      : Effect.succeed(state('idle', 'stopped')),
    reset: Effect.succeed(state('starting')),
    dispose: Effect.void,
  }
  registerIpcHandlers(
    { handle: (channel: string, handler: Handler) => void handlers.set(channel, handler) },
    { appInfo: Effect.succeed(info), agent: Effect.succeed(agent) },
    ipcRunner(Effect.runPromiseExit),
  )
  const invoke = (channel: string, ...args: Array<unknown>) => {
    const handler = handlers.get(channel)
    if (!handler) return Promise.reject(new Error(`no handler for ${channel}`))
    return Promise.resolve(handler({}, ...args))
  }
  return { handlers, sent, invoke }
}

describe('registerIpcHandlers', () => {
  test('registers every channel the preload invokes', () => {
    const { handlers } = setup()
    expect([...handlers.keys()].sort()).toEqual(
      [
        'main-menu:agent:abort',
        'main-menu:agent:get-state',
        'main-menu:agent:reset',
        'main-menu:agent:send-message',
        'main-menu:app:get-info',
      ],
    )
  })

  test('the payload-free channels return what the services return', async () => {
    const { invoke } = setup()
    expect(await invoke(IpcChannel.getInfo)).toEqual(info)
    expect(await invoke(IpcChannel.agentGetState)).toEqual(state('idle'))
    expect(await invoke(IpcChannel.agentAbort)).toEqual(state('idle', 'stopped'))
    expect(await invoke(IpcChannel.agentReset)).toEqual(state('starting'))
  })

  test('send-message decodes a good payload and returns the agent state', async () => {
    const { invoke, sent } = setup()
    expect(await invoke(IpcChannel.agentSendMessage, goodRequest)).toEqual(state('running'))
    expect(sent).toEqual([goodRequest as MainMenuAgentPromptRequest])
  })

  test('send-message accepts a payload with no thinking level', async () => {
    const { invoke, sent } = setup()
    const { thinkingLevel: _omitted, ...request } = goodRequest
    await invoke(IpcChannel.agentSendMessage, request)
    expect(sent[0]?.thinkingLevel).toBeUndefined()
  })

  test.each([
    ['no payload', undefined],
    ['no context', { message: 'hi' }],
    ['a blank message', { ...goodRequest, message: '   ' }],
    ['an unknown thinking level', { ...goodRequest, thinkingLevel: 'max' }],
    ['a context with a wrong field type', { ...goodRequest, context: { ...goodRequest.context, sceneId: 7 } }],
  ])('send-message rejects %s and never calls the agent', async (_name, payload) => {
    const { invoke, sent } = setup()
    const rejection = invoke(IpcChannel.agentSendMessage, payload)
    await expect(rejection).rejects.toThrow('main-menu:agent:send-message: bad payload')
    expect(sent).toEqual([])
  })

  test('a failed abort rejects the invoke with the failure message', async () => {
    const { invoke } = setup({ abortFails: true })
    await expect(invoke(IpcChannel.agentAbort)).rejects.toThrow('session gone')
  })
})
