/**
 * The Schemas of the messages between main and the window. Main decodes each
 * invoke payload with them. desktop/types/main-menu.ts derives the renderer's
 * types from them with type-only imports, so that file stays free of a runtime
 * `effect` import and can compile to CommonJS.
 */
import { Schema } from 'effect'
import type { MainMenuAgentModelId, MainMenuAgentThinkingLevel as ThinkingLevelId } from '../types/main-menu.js'

export const MainMenuCommand = Schema.Literals(['save-scene', 'export-project', 'deploy-project', 'open-project'])

export const MainMenuCommandEvent = Schema.Struct({
  command: Schema.mutableKey(MainMenuCommand),
})

export const MainMenuAgentContext = Schema.Struct({
  projectId: Schema.mutableKey(Schema.NullOr(Schema.String)),
  sceneId: Schema.mutableKey(Schema.String),
  selectedPath: Schema.mutableKey(Schema.NullOr(Schema.String)),
  selectedId: Schema.mutableKey(Schema.NullOr(Schema.String)),
  selectedName: Schema.mutableKey(Schema.NullOr(Schema.String)),
  selectedType: Schema.mutableKey(Schema.NullOr(Schema.String)),
  selectedAsset: Schema.mutableKey(Schema.NullOr(Schema.String)),
})

const thinkingLevelIds = ['off', 'minimal', 'low', 'medium', 'high', 'xhigh'] as const

/** The ids of MAIN_MENU_AGENT_THINKING_LEVELS. The two checks below keep both lists the same. */
export const MainMenuAgentThinkingLevel = Schema.Literals(thinkingLevelIds)
type SameIds<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false
const thinkingLevelsMatch: SameIds<typeof MainMenuAgentThinkingLevel.Type, ThinkingLevelId> = true
void thinkingLevelsMatch

export const MainMenuAgentPromptRequest = Schema.Struct({
  message: Schema.mutableKey(
    Schema.String.check(Schema.makeFilter((text: string) => text.trim().length > 0 || 'Message is required')),
  ),
  context: Schema.mutableKey(MainMenuAgentContext),
  thinkingLevel: Schema.mutableKey(Schema.optional(MainMenuAgentThinkingLevel)),
})

export const MainMenuAgentMessage = Schema.Struct({
  id: Schema.mutableKey(Schema.String),
  role: Schema.mutableKey(Schema.Literals(['user', 'assistant', 'tool', 'system', 'error'])),
  text: Schema.mutableKey(Schema.String),
  timestamp: Schema.mutableKey(Schema.Number),
})

const modelId: MainMenuAgentModelId = 'openai-codex/gpt-5.5'

export const MainMenuAgentState = Schema.Struct({
  status: Schema.mutableKey(Schema.Literals(['idle', 'running', 'starting', 'error'])),
  messages: Schema.mutableKey(Schema.mutable(Schema.Array(MainMenuAgentMessage))),
  modelId: Schema.mutableKey(Schema.Literal(modelId)),
  thinkingLevel: Schema.mutableKey(MainMenuAgentThinkingLevel),
  cwd: Schema.mutableKey(Schema.NullOr(Schema.String)),
  sessionId: Schema.mutableKey(Schema.NullOr(Schema.String)),
  sessionFile: Schema.mutableKey(Schema.NullOr(Schema.String)),
  activeTool: Schema.mutableKey(Schema.NullOr(Schema.String)),
  error: Schema.mutableKey(Schema.NullOr(Schema.String)),
})

export const MainMenuAgentEvent = Schema.Struct({
  type: Schema.mutableKey(Schema.Literal('state')),
  state: Schema.mutableKey(MainMenuAgentState),
})
