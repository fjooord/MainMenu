import { Schema } from "effect"

export const NodeKind = Schema.Literals(["source", "target", "residual"])
export type NodeKind = typeof NodeKind.Type
export const NodeStatus = Schema.Literals(["active", "pending_model", "generated", "failed", "final"])
export type NodeStatus = typeof NodeStatus.Type
export const SplitStatus = Schema.Literals(["pending_model", "generated", "failed", "approved"])
export type SplitStatus = typeof SplitStatus.Type

export const ProjectScreenRef = Schema.Struct({
  id: Schema.mutableKey(Schema.String),
  name: Schema.mutableKey(Schema.String),
  createdAt: Schema.mutableKey(Schema.String),
  updatedAt: Schema.mutableKey(Schema.String)
})
export type ProjectScreenRef = typeof ProjectScreenRef.Type

export const ExtractionProject = Schema.Struct({
  id: Schema.mutableKey(Schema.String),
  name: Schema.mutableKey(Schema.String),
  screens: Schema.mutableKey(Schema.mutable(Schema.Array(ProjectScreenRef))),
  createdAt: Schema.mutableKey(Schema.String),
  updatedAt: Schema.mutableKey(Schema.String)
})
export type ExtractionProject = typeof ExtractionProject.Type

export const CatalogSuggestion = Schema.Struct({
  id: Schema.mutableKey(Schema.String),
  label: Schema.mutableKey(Schema.String),
  description: Schema.mutableKey(Schema.String),
  instruction: Schema.mutableKey(Schema.String)
})
export type CatalogSuggestion = typeof CatalogSuggestion.Type

export const ExtractionScreen = Schema.Struct({
  id: Schema.mutableKey(Schema.String),
  projectId: Schema.mutableKey(Schema.String),
  name: Schema.mutableKey(Schema.String),
  sourceImage: Schema.mutableKey(Schema.String),
  rootNodeId: Schema.mutableKey(Schema.String),
  nodeOrder: Schema.mutableKey(Schema.mutable(Schema.Array(Schema.String))),
  splitOrder: Schema.mutableKey(Schema.mutable(Schema.Array(Schema.String))),
  catalogSuggestions: Schema.mutableKey(Schema.mutable(Schema.Array(CatalogSuggestion))),
  createdAt: Schema.mutableKey(Schema.String),
  updatedAt: Schema.mutableKey(Schema.String)
})
export type ExtractionScreen = typeof ExtractionScreen.Type

export const ExtractionNode = Schema.Struct({
  id: Schema.mutableKey(Schema.String),
  projectId: Schema.mutableKey(Schema.String),
  screenId: Schema.mutableKey(Schema.String),
  parentId: Schema.mutableKey(Schema.NullOr(Schema.String)),
  splitId: Schema.mutableKey(Schema.NullOr(Schema.String)),
  kind: Schema.mutableKey(NodeKind),
  label: Schema.mutableKey(Schema.String),
  imagePath: Schema.mutableKey(Schema.String),
  depth: Schema.mutableKey(Schema.Number),
  status: Schema.mutableKey(NodeStatus),
  instruction: Schema.mutableKey(Schema.NullOr(Schema.String)),
  createdAt: Schema.mutableKey(Schema.String),
  updatedAt: Schema.mutableKey(Schema.String)
})
export type ExtractionNode = typeof ExtractionNode.Type

export const ExtractionSplit = Schema.Struct({
  id: Schema.mutableKey(Schema.String),
  projectId: Schema.mutableKey(Schema.String),
  screenId: Schema.mutableKey(Schema.String),
  parentNodeId: Schema.mutableKey(Schema.String),
  instruction: Schema.mutableKey(Schema.String),
  targetNodeId: Schema.mutableKey(Schema.String),
  residualNodeId: Schema.mutableKey(Schema.String),
  status: Schema.mutableKey(SplitStatus),
  targetPrompt: Schema.mutableKey(Schema.optionalKey(Schema.String)),
  residualPrompt: Schema.mutableKey(Schema.optionalKey(Schema.String)),
  createdAt: Schema.mutableKey(Schema.String),
  updatedAt: Schema.mutableKey(Schema.String)
})
export type ExtractionSplit = typeof ExtractionSplit.Type

export const SplitPromptDraftSource = Schema.Literal("model")
export type SplitPromptDraftSource = typeof SplitPromptDraftSource.Type

export const SplitPromptDraft = Schema.Struct({
  parentNodeId: Schema.mutableKey(Schema.String),
  instruction: Schema.mutableKey(Schema.String),
  targetPrompt: Schema.mutableKey(Schema.String),
  residualPrompt: Schema.mutableKey(Schema.String),
  source: Schema.mutableKey(SplitPromptDraftSource),
  model: Schema.mutableKey(Schema.String),
  createdAt: Schema.mutableKey(Schema.String)
})
export type SplitPromptDraft = typeof SplitPromptDraft.Type

export const ProjectSummary = Schema.Struct({
  id: Schema.mutableKey(Schema.String),
  name: Schema.mutableKey(Schema.String),
  screenCount: Schema.mutableKey(Schema.Number),
  updatedAt: Schema.mutableKey(Schema.String)
})
export type ProjectSummary = typeof ProjectSummary.Type

export const ScreenWorkspaceData = Schema.Struct({
  project: Schema.mutableKey(ExtractionProject),
  screen: Schema.mutableKey(ExtractionScreen),
  nodes: Schema.mutableKey(Schema.mutable(Schema.Array(ExtractionNode))),
  splits: Schema.mutableKey(Schema.mutable(Schema.Array(ExtractionSplit)))
})
export type ScreenWorkspaceData = typeof ScreenWorkspaceData.Type
