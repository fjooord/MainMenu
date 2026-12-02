/** The project asset upload page at /projects/:projectId/assets/upload. */
import { Component, View } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Layer, Schema } from 'effect'
import { AsyncResult } from 'effect/reactivity'
import type { ProjectManifest } from '@/types/scene'
import { NotFound } from '../../../../components/NotFound'
import { GetProject } from '../../../../queries/GetProject'
import { SceneApi } from '../../../../shared/api'
import { ProjectMenuCommands } from '../../_components/ProjectMenuCommands'
import { ProjectAssetUploadForm } from './ProjectAssetUploadForm'

const ProjectAssetUploadView = <M>(h: Html.H<M>, projectId: string, project: ProjectManifest) =>
  h.main.class('min-h-[100dvh] bg-[#111] px-6 py-7 text-gray-300').children(
    ProjectMenuCommands(h, { key: 'menu', props: { projectId } }),
    h.div.class('mx-auto max-w-3xl').children(
      h.header.class('mb-6 flex flex-wrap items-start justify-between gap-4 border-b border-[#2a2a2a] pb-5').children(
        h.div.children(
          h.a
            .attr('href', `/projects/${encodeURIComponent(projectId)}/assets`)
            .class('mb-2 block text-xs text-gray-500 no-underline hover:text-gray-300')
            .children('Assets'),
          h.h1.class('text-2xl font-semibold tracking-wide text-gray-100').children('Upload'),
          h.p.class('mt-1 font-mono text-xs text-gray-600').children(project.name ?? projectId),
        ),
      ),
      ProjectAssetUploadForm(h, { key: 'form', props: { projectId } }),
    ),
  )

export const ProjectAssetUploadPageNoDeps = Html.component({
  name: 'ProjectAssetUploadPage',
  props: Schema.Struct({ projectId: Schema.String }),
  model: Schema.Null,
  message: Schema.Never,
  queries: { project: { query: GetProject, args: ({ props }) => ({ projectId: props.projectId }) } },
}).make({
  init: () => null,
  update: {},
  view: (h) =>
    AsyncResult.match(h.queries.project, {
      onInitial: () => View.text(''),
      onFailure: () => NotFound(h),
      onSuccess: ({ value }) => ProjectAssetUploadView(h, h.props.projectId, value),
    }),
})

export const ProjectAssetUploadPage = ProjectAssetUploadPageNoDeps.pipe(Component.provide(GetProject.layer.pipe(Layer.provide(SceneApi.layer))))
