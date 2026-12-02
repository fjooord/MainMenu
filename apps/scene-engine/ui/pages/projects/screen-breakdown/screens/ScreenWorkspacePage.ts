/** One reference screen at /projects/:projectId/screen-breakdown/screens/:screenId: its decomposition tree. */
import { Component, View } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Layer, Schema } from 'effect'
import { AsyncResult } from 'effect/reactivity'
import type { ScreenWorkspaceData } from '@/features/asset-extraction/types'
import { NotFound } from '../../../../components/NotFound'
import { GetScreenWorkspace } from '../../../../queries/GetScreenWorkspace'
import { SceneApi } from '../../../../shared/api'
import { ProjectMenuCommands } from '../../_components/ProjectMenuCommands'
import { ScreenWorkspace } from '../_components/ScreenWorkspace'

const ScreenWorkspaceView = <M>(h: Html.H<M>, projectId: string, screenId: string, workspace: ScreenWorkspaceData) =>
  h.main.class('app-shell').children(
    ProjectMenuCommands(h, { key: 'menu', props: { projectId } }),
    h.header.class('topbar').children(
      h.div.class('brand').children(
        h.p.class('eyebrow').children('Screen Breakdown'),
        h.h1.class('page-title').children(workspace.screen.name),
        h.p.class('page-subtitle').children('Split the source screen into target and residual branches until the leaves are atomic.'),
      ),
      h.div.class('button-row').children(
        h.a.class('button subtle').attr('href', `/projects/${projectId}/screen-breakdown`).children('Screen Breakdown'),
        h.a.class('button subtle').attr('href', `/projects/${projectId}/asset-workbench`).children('Asset Workbench'),
      ),
    ),
    ScreenWorkspace(h, { key: 'workspace', props: { projectId, screenId } }),
  )

export const ScreenWorkspacePageNoDeps = Html.component({
  name: 'ScreenWorkspacePage',
  props: Schema.Struct({ projectId: Schema.String, screenId: Schema.String }),
  model: Schema.Null,
  message: Schema.Never,
  queries: {
    workspace: { query: GetScreenWorkspace, args: ({ props }) => ({ projectId: props.projectId, screenId: props.screenId }) },
  },
}).make({
  init: () => null,
  update: {},
  view: (h) =>
    AsyncResult.match(h.queries.workspace, {
      onInitial: () => View.text(''),
      onFailure: () => NotFound(h),
      onSuccess: ({ value }) => ScreenWorkspaceView(h, h.props.projectId, h.props.screenId, value),
    }),
})

export const ScreenWorkspacePage = ScreenWorkspacePageNoDeps.pipe(Component.provide(GetScreenWorkspace.layer.pipe(Layer.provide(SceneApi.layer))))
