/** The screen breakdown at /projects/:projectId/screen-breakdown: the project's reference screens and the Add Reference form. */
import { Component, View } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Layer, Schema } from 'effect'
import { AsyncResult } from 'effect/reactivity'
import type { ScreenBreakdownPageData } from '@/types/wire'
import { NotFound } from '../../../components/NotFound'
import { GetScreenBreakdownPage } from '../../../queries/GetScreenBreakdownPage'
import { SceneApi } from '../../../shared/api'
import { ProjectMenuCommands } from '../_components/ProjectMenuCommands'
import { CreateScreenForm } from './_components/CreateScreenForm'

const screenThumbnailUrl = (projectId: string, screenId: string, version: string) =>
  `/api/projects/${projectId}/helpers/asset-extraction/screens/${screenId}/nodes/root/image?v=${encodeURIComponent(version)}`

const ScreenBreakdownView = <M>(h: Html.H<M>, projectId: string, { project, screens }: ScreenBreakdownPageData) => {
  const projectBase = `/projects/${encodeURIComponent(projectId)}`
  return h.main.class('app-shell').children(
    ProjectMenuCommands(h, { key: 'menu', props: { projectId } }),
    h.header.class('topbar').children(
      h.div.class('brand').children(
        h.p.class('eyebrow').children('Stage 01'),
        h.h1.class('page-title').children('Screen Breakdown'),
        h.p
          .class('page-subtitle')
          .children('Split still references for ', project.name ?? projectId, ' into isolated visual candidates.'),
      ),
      h.div.class('button-row').children(
        h.a.class('button subtle').attr('href', projectBase).children('Project'),
        h.a.class('button subtle').attr('href', `${projectBase}/asset-workbench`).children('Asset Workbench'),
      ),
    ),
    h.div.class('dashboard-grid').children(
      h.section.class('surface').children(
        h.div.class('surface-header').children(
          h.div.children(
            h.h2.class('surface-title').children('Reference Screens'),
            h.p.class('surface-note').children('Each source screen owns one decomposition tree.'),
          ),
          h.span.class('pill').children(String(screens.length), ' screens'),
        ),
        screens.length === 0
          ? h.div.class('empty').children(
              h.p.children('No screen breakdowns exist for this project yet.'),
              h.p.children('Add a source screen to start pulling out candidate assets.'),
            )
          : h.div.class('list').children(
              screens.map((screen) =>
                h.a
                  .key(screen.id)
                  .class('list-item screen-list-item')
                  .attr('href', `${projectBase}/screen-breakdown/screens/${screen.id}`)
                  .children(
                    h.div.class('screen-row-main').children(
                      h.div.children(h.p.class('surface-title').children(screen.name), h.p.class('meta').children(screen.id)),
                    ),
                    h.div.class('screen-thumb').children(
                      h.img
                        .attr('src', screenThumbnailUrl(projectId, screen.id, screen.updatedAt))
                        .attr('alt', screen.name)
                        .attr('loading', 'lazy')
                        .attr('decoding', 'async'),
                    ),
                  ),
              ),
            ),
      ),
      h.aside.class('project-side-stack').children(
        h.section.class('surface').children(
          h.div.class('surface-header').children(
            h.div.children(
              h.h2.class('surface-title').children('Add Reference'),
              h.p.class('surface-note').children('Use a full screenshot or still frame from the current project.'),
            ),
          ),
          CreateScreenForm(h, { key: 'add-reference', props: { projectId } }),
        ),
      ),
    ),
  )
}

export const ScreenBreakdownPageNoDeps = Html.component({
  name: 'ScreenBreakdownPage',
  props: Schema.Struct({ projectId: Schema.String }),
  model: Schema.Null,
  message: Schema.Never,
  queries: { page: { query: GetScreenBreakdownPage, args: ({ props }) => ({ projectId: props.projectId }) } },
}).make({
  init: () => null,
  update: {},
  view: (h) =>
    AsyncResult.match(h.queries.page, {
      onInitial: () => View.text(''),
      onFailure: () => NotFound(h),
      onSuccess: ({ value }) => ScreenBreakdownView(h, h.props.projectId, value),
    }),
})

export const ScreenBreakdownPage = ScreenBreakdownPageNoDeps.pipe(
  Component.provide(GetScreenBreakdownPage.layer.pipe(Layer.provide(SceneApi.layer))),
)
