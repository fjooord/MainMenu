/** The query tags: a Command that changes data lists the tags of the queries it makes stale. */
import { Query } from '@effect/ui'

export const WorkspaceTag = Query.Tag('workspace')
export const ProjectTag = Query.Tag('project')
export const ScenesTag = Query.Tag('scenes')
export const AssetsTag = Query.Tag('assets')
