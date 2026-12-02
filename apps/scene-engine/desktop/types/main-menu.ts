// TODO(port:S-STRUCT) MainMenuAppInfo stays a TypeScript type: it uses the type NodeJS.Platform, which has no Schema here.
import { Schema } from "effect"

// TODO(port:S-STRUCT) MainMenuAppInfo stays a TypeScript type: it uses the type NodeJS.Platform, which has no Schema here.
export interface MainMenuAppInfo {
  productName: 'Main Menu'
  version: string
  platform: NodeJS.Platform
  packaged: boolean
  workspacePath: string | null
  rendererUrl: string
}

export const MainMenuCommand = Schema.Literals(["save-scene", "export-project", "deploy-project", "open-project"])
export type MainMenuCommand = typeof MainMenuCommand.Type

export const MainMenuCommandEvent = Schema.Struct({
  command: Schema.mutableKey(MainMenuCommand)
})
export type MainMenuCommandEvent = typeof MainMenuCommandEvent.Type

export const MainMenuAgentContext = Schema.Struct({
  projectId: Schema.mutableKey(Schema.NullOr(Schema.String)),
  sceneId: Schema.mutableKey(Schema.String),
  selectedPath: Schema.mutableKey(Schema.NullOr(Schema.String)),
  selectedId: Schema.mutableKey(Schema.NullOr(Schema.String)),
  selectedName: Schema.mutableKey(Schema.NullOr(Schema.String)),
  selectedType: Schema.mutableKey(Schema.NullOr(Schema.String)),
  selectedAsset: Schema.mutableKey(Schema.NullOr(Schema.String))
})
export type MainMenuAgentContext = typeof MainMenuAgentContext.Type

export const MAIN_MENU_AGENT_MODEL = {
  id: 'openai-codex/gpt-5.5',
  provider: 'openai-codex',
  model: 'gpt-5.5',
  label: 'GPT-5.5',
} as const

export type MainMenuAgentModelId = typeof MAIN_MENU_AGENT_MODEL.id

export const DEFAULT_MAIN_MENU_AGENT_MODEL_ID: MainMenuAgentModelId = MAIN_MENU_AGENT_MODEL.id

export const MAIN_MENU_AGENT_THINKING_LEVELS = [
  { id: 'off', label: 'Off' },
  { id: 'minimal', label: 'Minimal' },
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Medium' },
  { id: 'high', label: 'High' },
  { id: 'xhigh', label: 'X High' },
] as const

export type MainMenuAgentThinkingLevelOption = (typeof MAIN_MENU_AGENT_THINKING_LEVELS)[number]
export type MainMenuAgentThinkingLevel = (typeof MAIN_MENU_AGENT_THINKING_LEVELS)[number]['id']

export const DEFAULT_MAIN_MENU_AGENT_THINKING_LEVEL: MainMenuAgentThinkingLevel = 'medium'

export function mainMenuAgentThinkingLevelOption(
  thinkingLevel: string | null | undefined,
): MainMenuAgentThinkingLevelOption {
  return (
    MAIN_MENU_AGENT_THINKING_LEVELS.find((option) => option.id === thinkingLevel) ??
    MAIN_MENU_AGENT_THINKING_LEVELS.find((option) => option.id === DEFAULT_MAIN_MENU_AGENT_THINKING_LEVEL) ??
    MAIN_MENU_AGENT_THINKING_LEVELS[0]
  )
}

// TODO(port:S-STRUCT) MainMenuAgentPromptRequest stays a TypeScript type: it uses MainMenuAgentThinkingLevel, which stays a TypeScript type.
export interface MainMenuAgentPromptRequest {
  message: string
  context: MainMenuAgentContext
  thinkingLevel?: MainMenuAgentThinkingLevel
}

export const MainMenuAgentMessage = Schema.Struct({
  id: Schema.mutableKey(Schema.String),
  role: Schema.mutableKey(Schema.Literals(["user", "assistant", "tool", "system", "error"])),
  text: Schema.mutableKey(Schema.String),
  timestamp: Schema.mutableKey(Schema.Number)
})
export type MainMenuAgentMessage = typeof MainMenuAgentMessage.Type

// TODO(port:S-STRUCT) MainMenuAgentState stays a TypeScript type: it uses MainMenuAgentModelId, which stays a TypeScript type.
export interface MainMenuAgentState {
  status: 'idle' | 'running' | 'starting' | 'error'
  messages: MainMenuAgentMessage[]
  modelId: MainMenuAgentModelId
  thinkingLevel: MainMenuAgentThinkingLevel
  cwd: string | null
  sessionId: string | null
  sessionFile: string | null
  activeTool: string | null
  error: string | null
}

// TODO(port:S-STRUCT) MainMenuAgentEvent stays a TypeScript type: it uses MainMenuAgentState, which stays a TypeScript type.
export interface MainMenuAgentEvent {
  type: 'state'
  state: MainMenuAgentState
}

export interface MainMenuBridge {
  app: {
    getInfo(): Promise<MainMenuAppInfo>
    onCommand(listener: (event: MainMenuCommandEvent) => void): () => void
  }
  agent: {
    getState(): Promise<MainMenuAgentState>
    sendMessage(request: MainMenuAgentPromptRequest): Promise<MainMenuAgentState>
    abort(): Promise<MainMenuAgentState>
    reset(): Promise<MainMenuAgentState>
    onEvent(listener: (event: MainMenuAgentEvent) => void): () => void
  }
}

declare global {
  interface Window {
    mainMenu?: MainMenuBridge
  }
}

export {}
