/** One asset workbench item at /projects/:projectId/asset-workbench/assets/:assetId: its source editor and preview. */
import { Component, View } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Layer, Schema } from 'effect'
import { AsyncResult } from 'effect/reactivity'
import type { AssetCreationRecord } from '@/features/asset-creation/types'
import { NotFound } from '../../../../components/NotFound'
import { GetAssetWorkbenchItemPage } from '../../../../queries/GetAssetWorkbenchItemPage'
import { SceneApi } from '../../../../shared/api'
import { ProjectMenuCommands } from '../../_components/ProjectMenuCommands'
import { ComponentCodeEditor } from '../_components/ComponentCodeEditor'

const AssetWorkbenchItemView = <M>(h: Html.H<M>, projectId: string, assetId: string, record: AssetCreationRecord) => {
  const base = `/api/projects/${projectId}/helpers/asset-creation/assets/${assetId}`
  const sourceUrl = `${base}/source?v=${encodeURIComponent(record.updatedAt)}`
  const renderUrl = record.renderImage ? `${base}/render?v=${encodeURIComponent(record.updatedAt)}` : null
  return h.main.class('min-h-[100dvh] bg-[#111] px-6 py-7 text-gray-300').children(
    ProjectMenuCommands(h, { key: 'menu', props: { projectId } }),
    h.div.class('mx-auto max-w-7xl').children(
      h.header.class('mb-6 flex flex-wrap items-start justify-between gap-4 border-b border-[#2a2a2a] pb-5').children(
        h.div.children(
          h.a
            .attr('href', `/projects/${encodeURIComponent(projectId)}/asset-workbench`)
            .class('mb-2 block text-xs text-gray-500 no-underline hover:text-gray-300')
            .children('Asset Workbench'),
          h.h1.class('text-2xl font-semibold tracking-wide text-gray-100').children(record.name),
          h.p.class('mt-1 font-mono text-xs text-gray-600').children(record.id),
        ),
        h.a
          .attr('href', `/projects/${encodeURIComponent(projectId)}/assets`)
          .class('rounded-sm border border-[#444] bg-[#202020] px-3 py-1.5 text-xs text-gray-200 no-underline hover:bg-[#2a2a2a] active:translate-y-px')
          .children('Assets'),
      ),
      ComponentCodeEditor(h, { key: 'editor', props: { initialRecord: record, sourceUrl, renderUrl } }),
    ),
  )
}

export const AssetWorkbenchItemPageNoDeps = Html.component({
  name: 'AssetWorkbenchItemPage',
  props: Schema.Struct({ projectId: Schema.String, assetId: Schema.String }),
  model: Schema.Null,
  message: Schema.Never,
  queries: {
    record: { query: GetAssetWorkbenchItemPage, args: ({ props }) => ({ projectId: props.projectId, assetId: props.assetId }) },
  },
}).make({
  init: () => null,
  update: {},
  view: (h) =>
    AsyncResult.match(h.queries.record, {
      onInitial: () => View.text(''),
      onFailure: () => NotFound(h),
      onSuccess: ({ value }) => AssetWorkbenchItemView(h, h.props.projectId, h.props.assetId, value),
    }),
})

export const AssetWorkbenchItemPage = AssetWorkbenchItemPageNoDeps.pipe(
  Component.provide(GetAssetWorkbenchItemPage.layer.pipe(Layer.provide(SceneApi.layer))),
)
