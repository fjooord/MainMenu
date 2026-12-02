/**
 * Every page URL of the old Next.js app, as one route table. The paths and
 * search keys are the same, so each old link and bookmark opens its page.
 * /upload and /asset-library are server redirects (server/app.ts); a click on
 * one in the app reloads the page, so the server answers it.
 */
import { Route } from '@effect/ui'
import { Schema } from 'effect'

const ProjectParams = { params: { projectId: Schema.String } }
const optional = Schema.optional(Schema.String)

export const AppRoute = Route.union({
  Dashboard: Route.make('/'),
  Editor: Route.make('/editor', { search: { project: optional, scene: optional } }),
  Scene: Route.make('/scenes/:id', { params: { id: Schema.String }, search: { project: optional, returnTo: optional } }),
  Upload: Route.make('/upload', { search: { project: optional } }),
  AssetLibrary: Route.make('/asset-library', { search: { project: optional, type: optional } }),
  Project: Route.make('/projects/:projectId', ProjectParams),
  ProjectAssets: Route.make('/projects/:projectId/assets', { ...ProjectParams, search: { type: optional } }),
  ProjectAssetUpload: Route.make('/projects/:projectId/assets/upload', ProjectParams),
  AssetWorkbench: Route.make('/projects/:projectId/asset-workbench', ProjectParams),
  AssetWorkbenchItem: Route.make('/projects/:projectId/asset-workbench/assets/:assetId', {
    params: { projectId: Schema.String, assetId: Schema.String },
  }),
  ComponentWorkbench: Route.make('/projects/:projectId/component-workbench', ProjectParams),
  ScreenBreakdown: Route.make('/projects/:projectId/screen-breakdown', ProjectParams),
  ScreenWorkspace: Route.make('/projects/:projectId/screen-breakdown/screens/:screenId', {
    params: { projectId: Schema.String, screenId: Schema.String },
  }),
  ProjectSettings: Route.make('/projects/:projectId/settings', ProjectParams),
  NotFound: Route.make('/*'),
})
export type AppRoute = typeof AppRoute.Type

/** The project a route belongs to: its path's project, else the `project` search key. */
export const projectIdOf = (route: AppRoute): string | null => {
  if ('projectId' in route.params) return route.params.projectId
  return 'project' in route.search ? route.search.project?.trim() || null : null
}

/** The editor and the scene preview fill the window, with no app chrome. */
export const isFullscreen = (route: AppRoute): boolean => route._tag === 'Editor' || route._tag === 'Scene'
