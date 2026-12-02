/**
 * The Schemas of the page-data answers: what a Next.js server component used
 * to read on the server, now sent by /api to the single-page app. The server
 * builds each answer, and the app decodes it with the same Schema. This file
 * imports no Node module, so the app can bundle it.
 */
import { Schema } from 'effect'
import { AssetCreationRecord, AssetCreationSummary } from '@/features/asset-creation/types'
import { ProjectScreenRef, ScreenWorkspaceData } from '@/features/asset-extraction/types'
import { AssetLibraryRecord, ProjectManifest } from '@/types/scene'

export const Diagnostic = Schema.Struct({
  level: Schema.Literals(['warning', 'error']),
  code: Schema.String,
  message: Schema.String,
  projectId: Schema.optionalKey(Schema.String),
  root: Schema.optionalKey(Schema.String),
})
export type Diagnostic = typeof Diagnostic.Type

export const ProjectSummary = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  entry: Schema.String,
  sceneCount: Schema.Number,
  description: Schema.optionalKey(Schema.String),
})
export type ProjectSummary = typeof ProjectSummary.Type

/** GET /api/workspace: the dashboard's projects and the catalog's diagnostics. */
export const WorkspaceOverview = Schema.Struct({
  projects: Schema.Array(ProjectSummary),
  diagnostics: Schema.Array(Diagnostic),
})
export type WorkspaceOverview = typeof WorkspaceOverview.Type

// ---------------------------------------------------------------------------
// The project pages (lane B): one answer per old server page under
// app/projects/[projectId], served by server/page-routes.ts.
// ---------------------------------------------------------------------------

/** One scene of a project, as discoverScenes lists it. */
export const SceneDescriptor = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  objectCount: Schema.Number,
  isEntry: Schema.Boolean,
})
export type SceneDescriptor = typeof SceneDescriptor.Type

/** GET /api/pages/projects/:projectId: the project and its scenes. */
export const ProjectPageData = Schema.Struct({
  project: ProjectManifest,
  scenes: Schema.Array(SceneDescriptor),
})
export type ProjectPageData = typeof ProjectPageData.Type

/** GET /api/pages/projects/:projectId/assets?type=: the project's assets of one type, or of all types, with their usage. */
export const ProjectAssetsPageData = Schema.Struct({
  project: ProjectManifest,
  assets: Schema.Array(AssetLibraryRecord),
})
export type ProjectAssetsPageData = typeof ProjectAssetsPageData.Type

/** GET /api/pages/projects/:projectId/asset-workbench: the project's asset workbench items. */
export const AssetWorkbenchPageData = Schema.Struct({
  project: ProjectManifest,
  assets: Schema.Array(AssetCreationSummary),
})
export type AssetWorkbenchPageData = typeof AssetWorkbenchPageData.Type

/** One component module of the project's module registry. `dir` is the folder of its path, or ''. */
export const ComponentModuleSummary = Schema.Struct({
  id: Schema.String,
  label: Schema.String,
  dir: Schema.String,
})
export type ComponentModuleSummary = typeof ComponentModuleSummary.Type

/** GET /api/pages/projects/:projectId/component-workbench: the project's component modules, by label. */
export const ComponentWorkbenchPageData = Schema.Struct({
  project: ProjectManifest,
  components: Schema.Array(ComponentModuleSummary),
})
export type ComponentWorkbenchPageData = typeof ComponentWorkbenchPageData.Type

/** GET /api/pages/projects/:projectId/screen-breakdown: the project's reference screens (none before the first). */
export const ScreenBreakdownPageData = Schema.Struct({
  project: ProjectManifest,
  screens: Schema.Array(ProjectScreenRef),
})
export type ScreenBreakdownPageData = typeof ScreenBreakdownPageData.Type

/** GET /api/pages/projects/:projectId/asset-workbench/assets/:assetId: one asset workbench item. */
export const AssetWorkbenchItemPageData = AssetCreationRecord
export type AssetWorkbenchItemPageData = typeof AssetWorkbenchItemPageData.Type

/** GET /api/pages/projects/:projectId/screen-breakdown/screens/:screenId: one screen's decomposition tree. */
export const ScreenWorkspacePageData = ScreenWorkspaceData
export type ScreenWorkspacePageData = typeof ScreenWorkspacePageData.Type
