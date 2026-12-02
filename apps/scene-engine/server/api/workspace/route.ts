import { Effect } from 'effect'
import { discoverProjectsWithDiagnostics } from '@/lib/scenes'
import { runRoute } from '@/server/runtime'
import type { WorkspaceOverview } from '@/types/wire'

/** The dashboard's data: every catalog project and the catalog's diagnostics. */
export function GET() {
  return runRoute(
    Effect.sync(() => {
      const { projects, diagnostics } = discoverProjectsWithDiagnostics()
      const overview: WorkspaceOverview = {
        projects: projects.map((project) => ({
          id: project.id,
          name: project.name,
          entry: project.entry,
          sceneCount: project.sceneCount,
          ...(project.description === undefined ? {} : { description: project.description }),
        })),
        diagnostics,
      }
      return Response.json(overview)
    }),
  )
}
