/**
 * The page-data routes of the project pages: what each old Next.js server
 * page read on the server, now an API answer that the page decodes with its
 * Schema from app/_engine/types/wire.ts. Same table shape as routes.ts.
 */
import * as assetWorkbenchItem from './api/pages/projects/[projectId]/asset-workbench/assets/[assetId]/route'
import * as assetWorkbench from './api/pages/projects/[projectId]/asset-workbench/route'
import * as projectAssets from './api/pages/projects/[projectId]/assets/route'
import * as componentWorkbench from './api/pages/projects/[projectId]/component-workbench/route'
import * as project from './api/pages/projects/[projectId]/route'
import * as screenBreakdown from './api/pages/projects/[projectId]/screen-breakdown/route'
import * as screenWorkspace from './api/pages/projects/[projectId]/screen-breakdown/screens/[screenId]/route'
import type { ApiRoute } from './routes'

type RouteModule = ApiRoute['handlers']

export const pageRoutes: ReadonlyArray<ApiRoute> = [
  { pattern: '/api/pages/projects/:projectId', handlers: project as RouteModule },
  { pattern: '/api/pages/projects/:projectId/assets', handlers: projectAssets as RouteModule },
  { pattern: '/api/pages/projects/:projectId/asset-workbench', handlers: assetWorkbench as RouteModule },
  { pattern: '/api/pages/projects/:projectId/asset-workbench/assets/:assetId', handlers: assetWorkbenchItem as RouteModule },
  { pattern: '/api/pages/projects/:projectId/component-workbench', handlers: componentWorkbench as RouteModule },
  { pattern: '/api/pages/projects/:projectId/screen-breakdown', handlers: screenBreakdown as RouteModule },
  { pattern: '/api/pages/projects/:projectId/screen-breakdown/screens/:screenId', handlers: screenWorkspace as RouteModule },
]
