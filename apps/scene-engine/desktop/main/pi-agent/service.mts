import fs from 'node:fs/promises'
import path from 'node:path'
import type { AgentSession, AgentSessionEvent } from '@mariozechner/pi-coding-agent'
import { Data, Effect } from 'effect'
import {
  DEFAULT_MAIN_MENU_AGENT_MODEL_ID,
  DEFAULT_MAIN_MENU_AGENT_THINKING_LEVEL,
  MAIN_MENU_AGENT_MODEL,
  mainMenuAgentThinkingLevelOption,
  type MainMenuAgentContext,
  type MainMenuAgentEvent,
  type MainMenuAgentMessage,
  type MainMenuAgentPromptRequest,
  type MainMenuAgentState,
  type MainMenuAgentThinkingLevel,
} from '../../types/main-menu.js'
import { resolveAgentWorkspace, type AgentWorkspace } from './project-workspace.mjs'

/** Loading the Pi SDK, finding the model or starting a Pi session failed. */
export class AgentSessionFailed extends Data.TaggedError('AgentSessionFailed')<{
  readonly message: string
  readonly cause: unknown
}> {}

/** The Pi session did not stop when asked. */
export class AgentAbortFailed extends Data.TaggedError('AgentAbortFailed')<{
  readonly message: string
  readonly cause: unknown
}> {}

interface PiAgentServiceOptions {
  appRoot: string
  /** PI_CODING_AGENT_DIR, read once in env.mts. */
  piCodingAgentDir: string | null
  /** SCENE_ENGINE_WORKSPACE_CATALOG, read once in env.mts. */
  workspaceCatalog: string | null
  sessionRoot: () => string
  packagedWorkspacePath: () => string | null
  publish: (event: MainMenuAgentEvent) => void
}

export interface PiAgentService {
  readonly getState: Effect.Effect<MainMenuAgentState>
  /** Sends a decoded prompt. A Pi failure shows in the returned state, never in the error channel. */
  readonly sendMessage: (request: MainMenuAgentPromptRequest) => Effect.Effect<MainMenuAgentState>
  readonly abort: Effect.Effect<MainMenuAgentState, AgentAbortFailed>
  readonly reset: Effect.Effect<MainMenuAgentState>
  readonly dispose: Effect.Effect<void>
}

function piAuthFileLabel(customAgentDir: string | null) {
  if (customAgentDir) return path.join(customAgentDir, 'auth.json')
  return '~/.pi/agent/auth.json'
}

function messageOf(error: unknown): string {
  if (error instanceof AgentSessionFailed) return messageOf(error.cause)
  return error instanceof Error ? error.message : String(error)
}

function normalizeError(error: unknown, customAgentDir: string | null) {
  const message = messageOf(error)
  if (/authentication token has been invalidated|try signing in again/i.test(message)) {
    return [
      message,
      '',
      `Scene Agent uses Pi auth storage at ${piAuthFileLabel(customAgentDir)}.`,
      'Run `pi`, use `/logout` to remove the stale ChatGPT Plus/Pro (Codex) credentials, then use `/login` and select ChatGPT Plus/Pro (Codex) for the account you want Main Menu to use.',
      'If you keep multiple Codex subscriptions, launch both `pi` and Main Menu with the same `PI_CODING_AGENT_DIR` value to pin this app to a dedicated auth profile.',
    ].join('\n')
  }
  return message
}

function textFromContent(content: unknown): string {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  return content
    .map((part) => {
      if (!part || typeof part !== 'object') return ''
      const block = part as { type?: string; text?: string; thinking?: string; name?: string }
      if (block.type === 'text') return block.text ?? ''
      if (block.type === 'thinking') return block.thinking ? '[thinking]' : ''
      if (block.type === 'toolCall') return block.name ? `[tool: ${block.name}]` : '[tool]'
      if (block.type === 'image') return '[image]'
      return ''
    })
    .filter(Boolean)
    .join('\n')
}

function textFromAgentMessage(message: unknown): string {
  if (!message || typeof message !== 'object') return ''
  const typed = message as { content?: unknown; errorMessage?: string }
  return textFromContent(typed.content) || typed.errorMessage || ''
}

const sessionFailed = (cause: unknown) => new AgentSessionFailed({ message: messageOf(cause), cause })

export function createPiAgentService(options: PiAgentServiceOptions): PiAgentService {
  const normalize = (error: unknown) => normalizeError(error, options.piCodingAgentDir)
  let agentSession: AgentSession | null = null
  let agentUnsubscribe: (() => void) | null = null
  let agentMessages: MainMenuAgentMessage[] = []
  let agentStatus: MainMenuAgentState['status'] = 'idle'
  let agentCwd: string | null = null
  let agentWorkspace: AgentWorkspace | null = null
  let agentSessionId: string | null = null
  let agentSessionFile: string | null = null
  let agentThinkingLevel: MainMenuAgentThinkingLevel = DEFAULT_MAIN_MENU_AGENT_THINKING_LEVEL
  let activeTool: string | null = null
  let agentError: string | null = null
  let activeAssistantMessageId: string | null = null
  let messageSequence = 0

  function nextMessageId(prefix: string) {
    messageSequence += 1
    return `${prefix}-${Date.now().toString(36)}-${messageSequence.toString(36)}`
  }

  function addAgentMessage(role: MainMenuAgentMessage['role'], text: string) {
    const message: MainMenuAgentMessage = {
      id: nextMessageId(role),
      role,
      text,
      timestamp: Date.now(),
    }
    agentMessages = [...agentMessages, message].slice(-80)
    return message
  }

  function updateAgentMessage(id: string, text: string) {
    agentMessages = agentMessages.map((message) => (message.id === id ? { ...message, text } : message))
  }

  function appendAgentMessageText(id: string, delta: string) {
    agentMessages = agentMessages.map((message) =>
      message.id === id ? { ...message, text: `${message.text}${delta}` } : message,
    )
  }

  function getState(): MainMenuAgentState {
    return {
      status: agentStatus,
      messages: agentMessages,
      modelId: DEFAULT_MAIN_MENU_AGENT_MODEL_ID,
      thinkingLevel: agentThinkingLevel,
      cwd: agentCwd,
      sessionId: agentSessionId,
      sessionFile: agentSessionFile,
      activeTool,
      error: agentError,
    }
  }

  function broadcastAgentState() {
    options.publish({ type: 'state', state: getState() })
  }

  function disposeSession() {
    agentUnsubscribe?.()
    agentSession?.dispose()
    agentSession = null
    agentUnsubscribe = null
    agentSessionId = null
    agentSessionFile = null
    activeTool = null
    activeAssistantMessageId = null
  }

  function workspaceForRequest(request: MainMenuAgentPromptRequest) {
    return resolveAgentWorkspace({
      appRoot: options.appRoot,
      packagedWorkspacePath: options.packagedWorkspacePath(),
      workspaceCatalog: options.workspaceCatalog,
      context: request.context,
    })
  }

  function thinkingLevelForRequest(request: MainMenuAgentPromptRequest): MainMenuAgentThinkingLevel {
    return mainMenuAgentThinkingLevelOption(request.thinkingLevel).id
  }

  function thinkingLevelLabel(thinkingLevel: MainMenuAgentThinkingLevel) {
    return mainMenuAgentThinkingLevelOption(thinkingLevel).label
  }

  function formatAgentPrompt(request: MainMenuAgentPromptRequest, workspace: AgentWorkspace) {
    const context: MainMenuAgentContext = request.context ?? {
      projectId: workspace.projectId,
      sceneId: 'unknown',
      selectedPath: null,
      selectedId: null,
      selectedName: null,
      selectedType: null,
      selectedAsset: null,
    }

    return [
      'You are Scene Agent running inside the Main Menu desktop editor.',
      `Model: ${MAIN_MENU_AGENT_MODEL.label} (${MAIN_MENU_AGENT_MODEL.id})`,
      `Thinking level: ${thinkingLevelLabel(agentThinkingLevel)}`,
      `Working directory: ${workspace.cwd}`,
      `Project workspace source: ${workspace.source}`,
      `Project: ${context.projectId ?? workspace.projectId ?? 'default'}`,
      `Project root: ${workspace.cwd}`,
      `Engine app root: ${options.appRoot}`,
      `Scene: ${context.sceneId}`,
      `Scene file: ${workspace.sceneFile ?? 'unknown'}`,
      `Project manifest: ${workspace.manifestFile ?? 'unknown'}`,
      `Asset registry: ${workspace.assetRegistryFile ?? 'unknown'}`,
      `Module registry: ${workspace.moduleRegistryFile ?? 'unknown'}`,
      `Selected layer path: ${context.selectedPath ?? 'none'}`,
      `Selected layer id: ${context.selectedId ?? 'none'}`,
      `Selected layer: ${context.selectedName ?? 'none'}`,
      `Selected type: ${context.selectedType ?? 'none'}`,
      `Selected asset: ${context.selectedAsset ?? 'none'}`,
      '',
      'Use the project workspace files as the source of truth. For normal authoring requests, read and write files under the project root. Keep edits scoped to the active scene/project unless the user explicitly asks for engine code changes.',
      'When the selected layer is a component or effect, resolve the selected asset in the module registry before editing implementation files. Existing reusable components live under Assets/Modules in external projects. For a new reusable component, add its module files, manifest, and module registry entry, then add or update the scene layer only if requested.',
      '',
      request.message.trim(),
    ].join('\n')
  }

  function handlePiEvent(event: AgentSessionEvent) {
    if (event.type === 'agent_start') {
      agentStatus = 'running'
      agentError = null
      activeTool = null
      activeAssistantMessageId = null
    } else if (event.type === 'message_start') {
      const message = event.message as { role?: string }
      if (message.role === 'assistant') {
        activeAssistantMessageId = addAgentMessage('assistant', '').id
      }
    } else if (event.type === 'message_update') {
      if (event.assistantMessageEvent.type === 'text_delta') {
        if (!activeAssistantMessageId) {
          activeAssistantMessageId = addAgentMessage('assistant', '').id
        }
        appendAgentMessageText(activeAssistantMessageId, event.assistantMessageEvent.delta)
      }
    } else if (event.type === 'message_end') {
      const message = event.message as { role?: string }
      if (message.role === 'assistant') {
        const text = textFromAgentMessage(event.message)
        if (activeAssistantMessageId && text) updateAgentMessage(activeAssistantMessageId, text)
        activeAssistantMessageId = null
      }
    } else if (event.type === 'tool_execution_start') {
      activeTool = event.toolName
      addAgentMessage('tool', `Running ${event.toolName}`)
    } else if (event.type === 'tool_execution_end') {
      addAgentMessage('tool', `${event.toolName} ${event.isError ? 'failed' : 'finished'}`)
      activeTool = null
    } else if (event.type === 'agent_end') {
      agentStatus = 'idle'
      activeTool = null
      activeAssistantMessageId = null
    } else if (event.type === 'compaction_start') {
      addAgentMessage('system', 'Compacting session context')
    } else if (event.type === 'compaction_end') {
      if (event.errorMessage) addAgentMessage('error', event.errorMessage)
    }

    broadcastAgentState()
  }

  const ensurePiAgentSession = Effect.fn('PiAgent.ensureSession')(function* (
    workspace: AgentWorkspace,
    thinkingLevel: MainMenuAgentThinkingLevel,
  ) {
    if (agentSession && agentCwd === workspace.cwd && agentThinkingLevel === thinkingLevel) return agentSession

    if (agentSession) {
      const workspaceChanged = agentCwd !== workspace.cwd
      const thinkingChanged = agentThinkingLevel !== thinkingLevel
      disposeSession()
      if (workspaceChanged) addAgentMessage('system', `Switched Scene Agent workspace to ${workspace.cwd}`)
      if (thinkingChanged) addAgentMessage('system', `Changed thinking level to ${thinkingLevelLabel(thinkingLevel)}`)
    }

    agentStatus = 'starting'
    agentError = null
    agentCwd = workspace.cwd
    agentWorkspace = workspace
    agentThinkingLevel = thinkingLevel
    broadcastAgentState()

    const sdk = yield* Effect.tryPromise({
      try: () => import('@mariozechner/pi-coding-agent'),
      catch: sessionFailed,
    })
    const sessionDir = path.join(options.sessionRoot(), workspace.projectId ?? 'default')
    yield* Effect.tryPromise({ try: () => fs.mkdir(sessionDir, { recursive: true }), catch: sessionFailed })
    const { authStorage, modelRegistry, model } = yield* Effect.try({
      try: () => {
        const authStorage = sdk.AuthStorage.create()
        const modelRegistry = sdk.ModelRegistry.create(authStorage)
        return {
          authStorage,
          modelRegistry,
          model: modelRegistry.find(MAIN_MENU_AGENT_MODEL.provider, MAIN_MENU_AGENT_MODEL.model),
        }
      },
      catch: sessionFailed,
    })
    if (!model) {
      const message = `Scene Agent model not found: ${MAIN_MENU_AGENT_MODEL.id}`
      return yield* new AgentSessionFailed({ message, cause: new Error(message) })
    }

    const result = yield* Effect.tryPromise({
      try: () =>
        sdk.createAgentSession({
          cwd: workspace.cwd,
          authStorage,
          modelRegistry,
          model,
          thinkingLevel,
          sessionManager: sdk.SessionManager.create(workspace.cwd, sessionDir),
        }),
      catch: sessionFailed,
    })

    agentSession = result.session
    agentSessionId = result.session.sessionId
    agentSessionFile = result.session.sessionFile ?? null
    agentUnsubscribe = result.session.subscribe(handlePiEvent)

    addAgentMessage('system', `Scene Agent session ready in ${agentCwd}`)
    if (result.modelFallbackMessage) addAgentMessage('system', result.modelFallbackMessage)
    agentStatus = 'idle'
    broadcastAgentState()
    return result.session
  })

  function showError(error: unknown) {
    agentStatus = 'error'
    agentError = normalize(error)
    addAgentMessage('error', agentError)
  }

  const sendMessage = Effect.fn('PiAgent.sendMessage')(function* (request: MainMenuAgentPromptRequest) {
    const message = request.message.trim()
    const workspace = workspaceForRequest(request)
    const thinkingLevel = thinkingLevelForRequest(request)
    addAgentMessage('user', message)
    agentStatus = 'running'
    agentError = null
    broadcastAgentState()

    yield* ensurePiAgentSession(workspace, thinkingLevel).pipe(
      Effect.map((session) => {
        const prompt = formatAgentPrompt({ ...request, message }, agentWorkspace ?? workspace)
        const sessionOptions = session.isStreaming ? { streamingBehavior: 'steer' as const } : undefined
        // The prompt runs on after the invoke returns. Its progress and its failure reach the window as state events.
        void session.prompt(prompt, sessionOptions).catch((error: unknown) => {
          showError(error)
          activeTool = null
          activeAssistantMessageId = null
          broadcastAgentState()
        })
      }),
      Effect.catch((error) =>
        Effect.sync(() => {
          showError(error)
          broadcastAgentState()
        }),
      ),
    )

    return getState()
  })

  const abort = Effect.gen(function* () {
    const session = agentSession
    if (session) {
      yield* Effect.tryPromise({
        try: () => session.abort(),
        catch: (cause) => new AgentAbortFailed({ message: messageOf(cause), cause }),
      })
    }
    agentStatus = 'idle'
    activeTool = null
    addAgentMessage('system', 'Stopped')
    broadcastAgentState()
    return getState()
  }).pipe(Effect.withSpan('PiAgent.abort'))

  const reset = Effect.sync(() => {
    disposeSession()
    agentMessages = []
    agentStatus = 'idle'
    agentCwd = null
    agentWorkspace = null
    agentError = null
    broadcastAgentState()
    return getState()
  })

  return {
    getState: Effect.sync(getState),
    sendMessage,
    abort,
    reset,
    dispose: Effect.sync(disposeSession),
  }
}
