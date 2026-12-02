/**
 * The Main Menu app: the app chrome (sidebar, crumbs) around the page for
 * the route, as the old root layout and AppChrome drew it. The editor and the
 * scene preview fill the window with no chrome. The chrome reads the active
 * project through GetProject, so a saved project setting shows here at once.
 */
import { Component, Head, Router, UiSchema } from '@effect/ui'
import { Html, HtmlHead } from '@effect/ui/html'
import { Layer, Schema } from 'effect'
import { AsyncResult } from 'effect/reactivity'
import type { ProjectManifest } from '@/types/scene'
import { PageFor } from './pages/pages'
import { GetProject } from './queries/GetProject'
import { AppRoute, isFullscreen, projectIdOf } from './routes'
import { SceneApi } from './shared/api'

const DEFAULT_APP_TITLE = 'Main Menu'

const SEGMENT_LABELS: Record<string, string> = {
  assets: 'Assets',
  upload: 'Upload',
  settings: 'Settings',
  'screen-breakdown': 'Screen Breakdown',
  'asset-workbench': 'Asset Workbench',
  'asset-extraction': 'Screen Breakdown',
  'asset-creation': 'Asset Workbench',
  'component-workbench': 'Component Workbench',
}

interface NavItem {
  readonly href: string
  readonly label: string
  readonly exact?: boolean
}

const projectAssetUrl = (projectId: string, logicalPath: string | undefined) =>
  logicalPath?.startsWith('/assets/') ? `/api/projects/${encodeURIComponent(projectId)}${logicalPath}` : null

const titleCaseSegment = (segment: string) => {
  const decoded = decodeURIComponent(segment)
  return (
    SEGMENT_LABELS[decoded] ??
    decoded
      .replace(/[-_]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/\b\w/g, (char) => char.toUpperCase())
  )
}

const pathProjectId = (route: AppRoute) => ('projectId' in route.params ? route.params.projectId : null)

const buildCrumbs = (pathname: string, projectId: string | null) => {
  const parts = pathname.split('/').filter(Boolean)
  if (parts.length === 0) return ['Workspace']
  if (projectId) return ['Workspace', titleCaseSegment(projectId), ...parts.slice(2).map(titleCaseSegment)]
  return ['Workspace', ...parts.map(titleCaseSegment)]
}

const isActive = (pathname: string, item: NavItem) =>
  item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`)

const NavLink = <M>(h: Html.H<M>, { key, item, pathname }: { readonly key: string; readonly item: NavItem; readonly pathname: string }) =>
  h.a
    .key(key)
    .class(isActive(pathname, item) ? 'unity-nav-link active' : 'unity-nav-link')
    .attr('href', item.href)
    .children(item.label)

const AppProps = Schema.Struct({ route: AppRoute })
const AppModel = Schema.Struct({ route: AppRoute })

export const AppMessage = UiSchema.TaggedEnum({
  ChangedRoute: { route: AppRoute },
})

const projectOf = (result: AsyncResult.AsyncResult<ProjectManifest, unknown>): ProjectManifest | null =>
  AsyncResult.isSuccess(result) ? result.value : null

const AppDef = Html.component({
  name: 'App',
  props: AppProps,
  model: AppModel,
  message: AppMessage,
  queries: {
    project: {
      query: GetProject,
      args: ({ model }) => {
        const projectId = projectIdOf(model.route)
        return projectId === null ? undefined : { projectId }
      },
    },
  },
})

/** The app without its Layers, for a test that provides its own. */
export const AppNoDeps = AppDef.make({
  init: ($) => ({ route: $.props.route }),
  update: {
    ChangedRoute: ($, { route }) => $.evolve({ route }),
  },
  head: ({ model, queries }) => {
    const projectId = projectIdOf(model.route)
    const project = projectId === null ? null : projectOf(queries.project)
    const title = project?.web?.title?.trim() || project?.name || DEFAULT_APP_TITLE
    const favicon = projectId === null ? null : projectAssetUrl(projectId, project?.web?.favicon)
    return [Head.title(title), ...(favicon === null ? [] : [HtmlHead.link({ key: 'project-favicon', rel: 'icon', href: favicon })])]
  },
  subscriptions: ({ model }) => [Router.subscription(AppRoute, model.route, (route) => AppMessage.ChangedRoute({ route }))],
  view: (h, { route }) => {
    const page = PageFor(h, route)
    if (isFullscreen(route)) return page
    const pathname = AppRoute.printPath(route)
    const projectId = pathProjectId(route)
    const project = projectId === null ? null : projectOf(h.queries.project)
    const favicon = projectId === null ? null : projectAssetUrl(projectId, project?.web?.favicon)
    const projectBase = projectId ? `/projects/${encodeURIComponent(projectId)}` : null
    const projectItems: ReadonlyArray<NavItem> = projectBase
      ? [
          { href: projectBase, label: 'Overview', exact: true },
          { href: `${projectBase}/settings`, label: 'Settings' },
          { href: `${projectBase}/screen-breakdown`, label: 'Screen Breakdown' },
          { href: `${projectBase}/asset-workbench`, label: 'Asset Workbench' },
          { href: `${projectBase}/component-workbench`, label: 'Component Workbench' },
          { href: `${projectBase}/assets`, label: 'Assets', exact: true },
        ]
      : []
    return h.div.class('unity-app-shell').children(
      h.aside.class('unity-sidebar').attr('aria-label', 'Application navigation').children(
        h.div.class('unity-brand').children(
          h.span.class('unity-brand-kicker').children('Scene Engine'),
          h.span.class('unity-brand-title').children('Main Menu'),
        ),
        h.nav.class('unity-nav').children(
          h.div.key('workspace').class('unity-nav-group').children(
            h.p.class('unity-nav-heading').children('Workspace'),
            NavLink(h, { key: '/', item: { href: '/', label: 'Projects', exact: true }, pathname }),
          ),
          projectId
            ? h.div.key('project').class('unity-nav-group').children(
                h.p.class('unity-nav-heading').children('Project'),
                h.div.class('unity-current-project-row').attr('title', project?.name ?? projectId).children(
                  h.span.class('unity-current-project-icon').attr('aria-hidden', 'true').children(
                    favicon ? h.img.attrs({ alt: '', src: favicon }) : null,
                  ),
                  h.p.class('unity-current-project').children(project?.name ?? titleCaseSegment(projectId)),
                ),
                projectItems.map((item) => NavLink(h, { key: item.href, item, pathname })),
              )
            : null,
        ),
      ),
      h.header.class('unity-titlebar').children(
        h.div.class('unity-crumbs').attr('aria-label', 'Current location').children(
          buildCrumbs(pathname, projectId).map((crumb, index) => h.span.key(`${crumb}-${index}`).class('unity-crumb').children(crumb)),
        ),
      ),
      h.div.class('unity-app-main').children(page),
    )
  },
})

export const App = AppNoDeps.pipe(Component.provide(GetProject.layer.pipe(Layer.provide(SceneApi.layer))))
