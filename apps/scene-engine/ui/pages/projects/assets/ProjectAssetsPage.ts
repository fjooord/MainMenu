/** The project assets page at /projects/:projectId/assets: the project's assets with their usage, filtered by ?type. */
import { Component, View } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Layer, Schema } from 'effect'
import { AsyncResult } from 'effect/reactivity'
import { ASSET_TYPES, isAssetType } from '@/lib/asset-types'
import type { AssetType } from '@/types/scene'
import type { ProjectAssetsPageData } from '@/types/wire'
import { NotFound } from '../../../components/NotFound'
import { GetProjectAssetsPage } from '../../../queries/GetProjectAssetsPage'
import { SceneApi } from '../../../shared/api'
import { ProjectMenuCommands } from '../_components/ProjectMenuCommands'

const typeHref = (projectId: string, type: AssetType | null) => {
  const base = `/projects/${encodeURIComponent(projectId)}/assets`
  return type ? `${base}?${new URLSearchParams({ type }).toString()}` : base
}

const ACTIVE = 'border-[#2a6da3] bg-[#173247] text-[#cfe6ff]'
const INACTIVE = 'border-[#333] bg-[#1d1d1d] text-gray-400 hover:bg-[#252525]'

const ProjectAssetsView = <M>(h: Html.H<M>, projectId: string, selectedType: AssetType | null, { project, assets }: ProjectAssetsPageData) =>
  h.main.class('min-h-[100dvh] bg-[#111] px-6 py-7 text-gray-300').children(
    ProjectMenuCommands(h, { key: 'menu', props: { projectId } }),
    h.div.class('mx-auto max-w-6xl').children(
      h.header.class('mb-6 flex flex-wrap items-start justify-between gap-4 border-b border-[#2a2a2a] pb-5').children(
        h.div.children(
          h.a
            .attr('href', `/projects/${encodeURIComponent(projectId)}`)
            .class('mb-2 block text-xs text-gray-500 no-underline hover:text-gray-300')
            .children(project.name ?? projectId),
          h.h1.class('text-2xl font-semibold tracking-wide text-gray-100').children('Assets'),
          h.p.class('mt-1 font-mono text-xs text-gray-600').children(projectId, ' project assets'),
        ),
        h.a
          .attr('href', `/projects/${encodeURIComponent(projectId)}/assets/upload`)
          .class('rounded-sm border border-[#2a6da3] bg-[#173247] px-3 py-1.5 text-xs text-[#cfe6ff] no-underline hover:bg-[#1d3d54] active:translate-y-px')
          .children('Upload'),
      ),
      h.nav.class('mb-5 flex flex-wrap gap-2').children(
        h.a
          .key('all')
          .attr('href', typeHref(projectId, null))
          .class(`rounded-sm border px-2.5 py-1 text-xs no-underline ${selectedType ? INACTIVE : ACTIVE}`)
          .children('All'),
        ASSET_TYPES.map((type) =>
          h.a
            .key(type)
            .attr('href', typeHref(projectId, type))
            .class(`rounded-sm border px-2.5 py-1 text-xs no-underline ${selectedType === type ? ACTIVE : INACTIVE}`)
            .children(type),
        ),
      ),
      assets.length === 0
        ? h.div.class('border-y border-[#242424] py-8 text-sm text-gray-500').children('No assets match the current project filter.')
        : h.div.class('overflow-x-auto border-y border-[#242424]').children(
            h.table.class('w-full min-w-[760px] border-collapse text-left text-sm').children(
              h.thead.children(
                h.tr.class('border-b border-[#2a2a2a] font-mono text-[11px] uppercase tracking-wide text-gray-600').children(
                  h.th.class('py-2 pr-4 font-medium').children('Asset'),
                  h.th.class('py-2 pr-4 font-medium').children('Type'),
                  h.th.class('py-2 pr-4 font-medium').children('File'),
                  h.th.class('py-2 pr-4 font-medium').children('Usage'),
                ),
              ),
              h.tbody.class('divide-y divide-[#242424]').children(
                assets.map((asset) => {
                  const usageCount = asset.usageCount ?? 0
                  return h.tr.key(asset.id).children(
                    h.td.class('py-3 pr-4 align-top').children(
                      h.p.class('m-0 font-medium text-gray-100').children(asset.label),
                      h.p.class('mt-0.5 font-mono text-xs text-gray-600').children(asset.id),
                    ),
                    h.td.class('py-3 pr-4 align-top font-mono text-xs text-gray-400').children(asset.type),
                    h.td.class('max-w-[420px] py-3 pr-4 align-top font-mono text-xs text-gray-500').children(
                      h.span.class('block truncate').children(asset.file),
                    ),
                    h.td
                      .class('py-3 pr-4 align-top text-xs text-gray-400')
                      .children(usageCount > 0 ? `${usageCount} reference${usageCount === 1 ? '' : 's'}` : 'Unused'),
                  )
                }),
              ),
            ),
          ),
    ),
  )

export const ProjectAssetsPageNoDeps = Html.component({
  name: 'ProjectAssetsPage',
  props: Schema.Struct({ projectId: Schema.String, type: Schema.NullOr(Schema.String) }),
  model: Schema.Null,
  message: Schema.Never,
  queries: {
    page: {
      query: GetProjectAssetsPage,
      args: ({ props }) => ({ projectId: props.projectId, type: props.type && isAssetType(props.type) ? props.type : null }),
    },
  },
}).make({
  init: () => null,
  update: {},
  view: (h) =>
    AsyncResult.match(h.queries.page, {
      onInitial: () => View.text(''),
      onFailure: () => NotFound(h),
      onSuccess: ({ value }) => {
        const type = h.props.type
        return ProjectAssetsView(h, h.props.projectId, type && isAssetType(type) ? type : null, value)
      },
    }),
})

export const ProjectAssetsPage = ProjectAssetsPageNoDeps.pipe(Component.provide(GetProjectAssetsPage.layer.pipe(Layer.provide(SceneApi.layer))))
