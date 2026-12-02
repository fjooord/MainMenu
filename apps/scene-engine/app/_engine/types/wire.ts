/**
 * The Schemas of the page-data answers: what a Next.js server component used
 * to read on the server, now sent by /api to the single-page app. The server
 * builds each answer, and the app decodes it with the same Schema. This file
 * imports no Node module, so the app can bundle it.
 */
import { Schema } from 'effect'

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
