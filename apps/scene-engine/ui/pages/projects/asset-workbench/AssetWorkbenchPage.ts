/** The asset workbench at /projects/:projectId/asset-workbench: the project's atomic assets and the New Asset form. */
import { Component, View } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Layer, Schema } from 'effect'
import { AsyncResult } from 'effect/reactivity'
import type { AssetWorkbenchPageData } from '@/types/wire'
import { NotFound } from '../../../components/NotFound'
import { GetAssetWorkbenchPage } from '../../../queries/GetAssetWorkbenchPage'
import { SceneApi } from '../../../shared/api'
import { ProjectMenuCommands } from '../_components/ProjectMenuCommands'
import { AssetCreationDropzone } from './_components/AssetCreationDropzone'

const AssetWorkbenchView = <M>(h: Html.H<M>, projectId: string, { project, assets }: AssetWorkbenchPageData) => {
  const projectBase = `/projects/${encodeURIComponent(projectId)}`
  return h.main.class('min-h-[100dvh] bg-[#111] px-6 py-7 text-gray-300').children(
    ProjectMenuCommands(h, { key: 'menu', props: { projectId } }),
    h.div.class('mx-auto max-w-6xl').children(
      h.header.class('mb-6 flex flex-wrap items-start justify-between gap-4 border-b border-[#2a2a2a] pb-5').children(
        h.div.children(
          h.a.attr('href', projectBase).class('mb-2 block text-xs text-gray-500 no-underline hover:text-gray-300').children('Project'),
          h.h1.class('text-2xl font-semibold tracking-wide text-gray-100').children('Asset Workbench'),
          h.p.class('mt-1 text-sm text-gray-500').children('Refine atomic visual pieces for ', project.name ?? projectId, '.'),
        ),
      ),
      h.div.class('grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]').children(
        h.section.children(
          h.h2.class('mb-3 text-sm font-semibold uppercase tracking-wide text-gray-400').children('Atomic Assets'),
          assets.length === 0
            ? h.div.class('border-y border-[#242424] py-8 text-sm text-gray-500').children('No asset workbench items yet.')
            : h.div.class('divide-y divide-[#242424] border-y border-[#242424]').children(
                assets.map((asset) =>
                  h.a
                    .key(asset.id)
                    .attr('href', `${projectBase}/asset-workbench/assets/${asset.id}`)
                    .class('grid gap-3 py-4 no-underline md:grid-cols-[1fr_auto] md:items-center')
                    .children(
                      h.div.class('min-w-0').children(
                        h.div.class('flex flex-wrap items-center gap-2').children(
                          h.p.class('m-0 text-sm font-medium text-gray-100').children(asset.name),
                          asset.promotedAssetId
                            ? h.span
                                .class(
                                  'rounded-sm border border-[#315a3f] bg-[#17281d] px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wide text-emerald-300',
                                )
                                .children('Published')
                            : null,
                        ),
                        h.p.class('mt-1 font-mono text-xs text-gray-600').children(asset.id),
                      ),
                      h.span.class('rounded-sm border border-[#333] bg-[#222] px-2.5 py-1 text-xs text-gray-200').children('Open'),
                    ),
                ),
              ),
        ),
        h.aside.children(
          h.h2.class('mb-3 text-sm font-semibold uppercase tracking-wide text-gray-400').children('New Asset'),
          AssetCreationDropzone(h, { key: 'new-asset', props: { projectId } }),
        ),
      ),
    ),
  )
}

export const AssetWorkbenchPageNoDeps = Html.component({
  name: 'AssetWorkbenchPage',
  props: Schema.Struct({ projectId: Schema.String }),
  model: Schema.Null,
  message: Schema.Never,
  queries: { page: { query: GetAssetWorkbenchPage, args: ({ props }) => ({ projectId: props.projectId }) } },
}).make({
  init: () => null,
  update: {},
  view: (h) =>
    AsyncResult.match(h.queries.page, {
      onInitial: () => View.text(''),
      onFailure: () => NotFound(h),
      onSuccess: ({ value }) => AssetWorkbenchView(h, h.props.projectId, value),
    }),
})

export const AssetWorkbenchPage = AssetWorkbenchPageNoDeps.pipe(Component.provide(GetAssetWorkbenchPage.layer.pipe(Layer.provide(SceneApi.layer))))
