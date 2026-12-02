/**
 * The page for each route. Every page but the not-found view is lazy: its
 * chunk loads when its route first shows (pages/lazy.ts). A page that finds
 * no project, scene or asset shows the not-found view itself, as the old
 * server pages did with notFound().
 */
import { View } from '@effect/ui'
import type { Html } from '@effect/ui/html'
import { NotFound } from '../components/NotFound'
import { AppRoute } from '../routes'
import * as Lazy from './lazy'
import { ServerRedirect } from './redirect/ServerRedirect'

/** What a lazy page shows while its chunk loads (nothing, as the server-rendered pages did), or when it fails. */
const fallback =
  <M>(h: Html.H<M>) =>
  (result: { readonly _tag: 'Initial' | 'Failure' }) =>
    result._tag === 'Failure' ? h.p.attr('role', 'alert').children('Could not load this page. Reload to try again.') : View.text('')

export const pageFor = <M>(h: Html.H<M>, route: AppRoute) => {
  // Each page instance is keyed by its URL, so a new project or scene mounts a fresh page.
  const key = AppRoute.print(route)
  const common = { key, fallback: fallback(h) }
  switch (route._tag) {
    case 'Dashboard':
      return Lazy.DashboardPage(h, common)
    case 'Editor':
      return Lazy.EditorPage(h, { ...common, props: { projectId: route.search.project ?? null, sceneId: route.search.scene ?? 'title' } })
    case 'Scene':
      return Lazy.ScenePage(h, {
        ...common,
        props: { id: route.params.id, projectId: route.search.project ?? null, returnTo: route.search.returnTo ?? null },
      })
    case 'Upload':
    case 'AssetLibrary':
      return ServerRedirect(h, { key })
    case 'Project':
      return Lazy.ProjectPage(h, { ...common, props: { projectId: route.params.projectId } })
    case 'ProjectAssets':
      return Lazy.ProjectAssetsPage(h, { ...common, props: { projectId: route.params.projectId, type: route.search.type ?? null } })
    case 'ProjectAssetUpload':
      return Lazy.ProjectAssetUploadPage(h, { ...common, props: { projectId: route.params.projectId } })
    case 'AssetWorkbench':
      return Lazy.AssetWorkbenchPage(h, { ...common, props: { projectId: route.params.projectId } })
    case 'AssetWorkbenchItem':
      return Lazy.AssetWorkbenchItemPage(h, { ...common, props: { projectId: route.params.projectId, assetId: route.params.assetId } })
    case 'ComponentWorkbench':
      return Lazy.ComponentWorkbenchPage(h, { ...common, props: { projectId: route.params.projectId } })
    case 'ScreenBreakdown':
      return Lazy.ScreenBreakdownPage(h, { ...common, props: { projectId: route.params.projectId } })
    case 'ScreenWorkspace':
      return Lazy.ScreenWorkspacePage(h, { ...common, props: { projectId: route.params.projectId, screenId: route.params.screenId } })
    case 'ProjectSettings':
      return Lazy.ProjectSettingsPage(h, { ...common, props: { projectId: route.params.projectId } })
    case 'NotFound':
      return NotFound(h)
  }
}
