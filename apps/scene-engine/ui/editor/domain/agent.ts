/**
 * The Scene Agent's data as the window sees it: the Schemas of the bridge's
 * answers (the same shapes as desktop/main/ipc-schema.mts) and the panel's
 * labels and classes.
 */
import { Schema } from 'effect'
import type { SceneJson } from '@/types/scene'
import {
  DEFAULT_MAIN_MENU_AGENT_MODEL_ID,
  DEFAULT_MAIN_MENU_AGENT_THINKING_LEVEL,
  MAIN_MENU_AGENT_THINKING_LEVELS,
  type MainMenuAgentContext,
} from '../../../desktop/types/main-menu'
import { resolveLayer } from './scene-ops'

export const MenuCommand = Schema.Literals(['save-scene', 'export-project', 'deploy-project', 'open-project'])
export type MenuCommand = typeof MenuCommand.Type

export const ThinkingLevel = Schema.Literals(['off', 'minimal', 'low', 'medium', 'high', 'xhigh'])
export type ThinkingLevel = typeof ThinkingLevel.Type

export const AgentRole = Schema.Literals(['user', 'assistant', 'tool', 'system', 'error'])
export type AgentRole = typeof AgentRole.Type

export const AgentMessage = Schema.Struct({
  id: Schema.String,
  role: AgentRole,
  text: Schema.String,
  timestamp: Schema.Number,
})

export const AgentState = Schema.Struct({
  status: Schema.Literals(['idle', 'running', 'starting', 'error']),
  messages: Schema.Array(AgentMessage),
  // The bridge may send another model id; the panel shows the one model it knows.
  modelId: Schema.String,
  thinkingLevel: Schema.String,
  cwd: Schema.NullOr(Schema.String),
  sessionId: Schema.NullOr(Schema.String),
  sessionFile: Schema.NullOr(Schema.String),
  activeTool: Schema.NullOr(Schema.String),
  error: Schema.NullOr(Schema.String),
})
export type AgentState = typeof AgentState.Type

export const initialAgentState: AgentState = {
  status: 'idle',
  messages: [],
  modelId: DEFAULT_MAIN_MENU_AGENT_MODEL_ID,
  thinkingLevel: DEFAULT_MAIN_MENU_AGENT_THINKING_LEVEL,
  cwd: null,
  sessionId: null,
  sessionFile: null,
  activeTool: null,
  error: null,
}

/** A known thinking level for any string, as mainMenuAgentThinkingLevelOption reads it. */
export const thinkingLevelOf = (value: string | null | undefined): ThinkingLevel =>
  MAIN_MENU_AGENT_THINKING_LEVELS.find((option) => option.id === value)?.id ?? DEFAULT_MAIN_MENU_AGENT_THINKING_LEVEL

export const isBusy = (state: AgentState): boolean => state.status === 'running' || state.status === 'starting'

/** What the agent is told about the editor: the scene and the selected layer. */
export const AgentContext = Schema.Struct({
  projectId: Schema.NullOr(Schema.String),
  sceneId: Schema.String,
  selectedPath: Schema.NullOr(Schema.String),
  selectedId: Schema.NullOr(Schema.String),
  selectedName: Schema.NullOr(Schema.String),
  selectedType: Schema.NullOr(Schema.String),
  selectedAsset: Schema.NullOr(Schema.String),
})

export const contextFromSelection = (input: {
  readonly projectId: string | null
  readonly sceneId: string
  readonly scene: SceneJson | null
  readonly selectedPath: string | null
}): MainMenuAgentContext => {
  const layer = input.scene && input.selectedPath ? resolveLayer(input.scene, input.selectedPath) : null
  return {
    projectId: input.projectId,
    sceneId: input.sceneId,
    selectedPath: input.selectedPath,
    selectedId: layer?.id != null ? String(layer.id) : null,
    selectedName: layer ? String(layer.name ?? layer.id ?? 'Unnamed layer') : null,
    selectedType: layer ? String(layer.type ?? 'unknown') : null,
    selectedAsset: layer?.asset != null ? String(layer.asset) : null,
  }
}

export const roleClass = (role: AgentRole): string => {
  if (role === 'user') return 'ml-7 border-[#4b5563] bg-[#2a2f36] text-gray-100'
  if (role === 'assistant') return 'mr-4 border-[#314252] bg-[#202832] text-gray-100'
  if (role === 'error') return 'border-[#6e3434] bg-[#2b1919] text-[#f0aaaa]'
  if (role === 'tool') return 'border-[#3d3d3d] bg-[#171717] text-gray-500'
  return 'border-[#343434] bg-[#181818] text-gray-500'
}

export const roleLabel = (role: AgentRole): string => {
  if (role === 'user') return 'You'
  if (role === 'assistant') return 'Scene Agent'
  if (role === 'tool') return 'Tool'
  if (role === 'error') return 'Error'
  return 'System'
}

export const statusText = (state: AgentState, bridgeAvailable: boolean): string => {
  if (!bridgeAvailable) return 'Unavailable'
  if (state.activeTool) return `Running ${state.activeTool}`
  if (state.status === 'starting') return 'Starting'
  if (state.status === 'running') return 'Running'
  if (state.status === 'error') return 'Error'
  return 'Idle'
}
