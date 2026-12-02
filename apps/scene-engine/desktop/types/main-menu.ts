// The types the window and main share. The message types come from the Schemas
// in desktop/main/ipc-schema.mts through type-only imports: this file compiles to
// CommonJS for the preload, and Node 20 cannot require() the ESM-only effect.
import type * as Ipc from '../main/ipc-schema.mjs'

// MainMenuAppInfo stays an interface: main builds it and never decodes it.
export interface MainMenuAppInfo {
  productName: 'Main Menu'
  version: string
  platform: NodeJS.Platform
  packaged: boolean
  workspacePath: string | null
  rendererUrl: string
}

export type MainMenuCommand = typeof Ipc.MainMenuCommand.Type
export type MainMenuCommandEvent = typeof Ipc.MainMenuCommandEvent.Type
export type MainMenuAgentContext = typeof Ipc.MainMenuAgentContext.Type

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

export type MainMenuAgentPromptRequest = typeof Ipc.MainMenuAgentPromptRequest.Type
export type MainMenuAgentMessage = typeof Ipc.MainMenuAgentMessage.Type
export type MainMenuAgentState = typeof Ipc.MainMenuAgentState.Type
export type MainMenuAgentEvent = typeof Ipc.MainMenuAgentEvent.Type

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
