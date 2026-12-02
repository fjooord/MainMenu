/**
 * The app's HTTP boundary: one table of every API route, from the old
 * Next.js app/api folder. Each pattern keeps the old URL: `:name` is one
 * path segment, `*name` the rest of the path as a list (Next's [...name]).
 * Each module exports its handlers by HTTP method, as Next's route files did.
 */
import * as r0 from './api/asset-library/route'
import * as r1 from './api/assets/[type]/route'
import * as r2 from './api/export/route'
import * as r3 from './api/fonts/route'
import * as r4 from './api/projects/[projectId]/deploy/route'
import * as r5 from './api/projects/[projectId]/fonts/[...path]/route'
import * as r6 from './api/projects/[projectId]/helpers/asset-extraction/screens/[screenId]/nodes/[nodeId]/finalize/route'
import * as r7 from './api/projects/[projectId]/helpers/asset-extraction/screens/[screenId]/nodes/[nodeId]/image/route'
import * as r8 from './api/projects/[projectId]/helpers/asset-extraction/screens/[screenId]/nodes/[nodeId]/split-draft/route'
import * as r9 from './api/projects/[projectId]/helpers/asset-extraction/screens/[screenId]/nodes/[nodeId]/split/generate/route'
import * as r10 from './api/projects/[projectId]/helpers/asset-extraction/screens/[screenId]/nodes/[nodeId]/split/route'
import * as r11 from './api/projects/[projectId]/helpers/asset-extraction/screens/[screenId]/splits/route'
import * as r12 from './api/projects/[projectId]/helpers/asset-extraction/screens/route'
import * as r13 from './api/projects/[projectId]/modules/[...path]/route'
import * as r14 from './api/projects/[projectId]/registries/[registry]/route'
import * as r15 from './api/projects/[projectId]/route'
import * as r16 from './api/registry/[id]/route'
import * as r17 from './api/scenes/[id]/route'
import * as r18 from './api/scenes/route'
import * as r19 from './api/upload/route'
import * as projectAsset from './api/projects/[projectId]/assets/[type]/[...path]/route'
import * as workspace from './api/workspace/route'
import { pageRoutes } from './page-routes'

export type RouteParams = Record<string, string | ReadonlyArray<string>>
export type RouteHandler = (req: Request, context: { params: Promise<never> }) => Response | Promise<Response>
type RouteModule = Partial<Record<'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', RouteHandler>>

export interface ApiRoute {
  readonly pattern: string
  readonly handlers: RouteModule
}

/** Every API route. Order does not matter: a pattern matches only paths with its own segment count, except `*`. */
export const apiRoutes: ReadonlyArray<ApiRoute> = [
  { pattern: '/api/asset-library', handlers: r0 as RouteModule },
  { pattern: '/api/assets/:type', handlers: r1 as RouteModule },
  { pattern: '/api/export', handlers: r2 as RouteModule },
  { pattern: '/api/fonts', handlers: r3 as RouteModule },
  { pattern: '/api/projects/:projectId/deploy', handlers: r4 as RouteModule },
  { pattern: '/api/projects/:projectId/fonts/*path', handlers: r5 as RouteModule },
  { pattern: '/api/projects/:projectId/helpers/asset-extraction/screens/:screenId/nodes/:nodeId/finalize', handlers: r6 as RouteModule },
  { pattern: '/api/projects/:projectId/helpers/asset-extraction/screens/:screenId/nodes/:nodeId/image', handlers: r7 as RouteModule },
  { pattern: '/api/projects/:projectId/helpers/asset-extraction/screens/:screenId/nodes/:nodeId/split-draft', handlers: r8 as RouteModule },
  { pattern: '/api/projects/:projectId/helpers/asset-extraction/screens/:screenId/nodes/:nodeId/split/generate', handlers: r9 as RouteModule },
  { pattern: '/api/projects/:projectId/helpers/asset-extraction/screens/:screenId/nodes/:nodeId/split', handlers: r10 as RouteModule },
  { pattern: '/api/projects/:projectId/helpers/asset-extraction/screens/:screenId/splits', handlers: r11 as RouteModule },
  { pattern: '/api/projects/:projectId/helpers/asset-extraction/screens', handlers: r12 as RouteModule },
  { pattern: '/api/projects/:projectId/assets/:type/*path', handlers: projectAsset as RouteModule },
  { pattern: '/api/projects/:projectId/modules/*path', handlers: r13 as RouteModule },
  { pattern: '/api/projects/:projectId/registries/:registry', handlers: r14 as RouteModule },
  { pattern: '/api/projects/:projectId', handlers: r15 as RouteModule },
  { pattern: '/api/registry/:id', handlers: r16 as RouteModule },
  { pattern: '/api/scenes/:id', handlers: r17 as RouteModule },
  { pattern: '/api/scenes', handlers: r18 as RouteModule },
  { pattern: '/api/upload', handlers: r19 as RouteModule },
  { pattern: '/api/workspace', handlers: workspace as RouteModule },
  ...pageRoutes,
]
