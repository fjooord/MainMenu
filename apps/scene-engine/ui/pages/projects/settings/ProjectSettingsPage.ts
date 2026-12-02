/** The project settings page at /projects/:projectId/settings: the website globals every exported scene shares. */
import { Component, View } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Layer, Schema } from 'effect'
import { AsyncResult } from 'effect/reactivity'
import type { ProjectManifest } from '@/types/scene'
import { NotFound } from '../../../components/NotFound'
import { GetProject } from '../../../queries/GetProject'
import { SceneApi } from '../../../shared/api'
import { ProjectMenuCommands } from '../_components/ProjectMenuCommands'
import { ProjectSettingsForm } from './ProjectSettingsForm'

const ProjectSettingsView = <M>(h: Html.H<M>, projectId: string, project: ProjectManifest) =>
  h.main.class('min-h-[100dvh] bg-[#111] px-6 py-7 text-gray-300').children(
    ProjectMenuCommands(h, { key: 'menu', props: { projectId } }),
    h.div.class('mx-auto max-w-4xl').children(
      h.header.class('mb-6 border-b border-[#2a2a2a] pb-5').children(
        h.a
          .attr('href', `/projects/${encodeURIComponent(projectId)}`)
          .class('mb-2 block text-xs text-gray-500 no-underline hover:text-gray-300')
          .children(project.name ?? projectId),
        h.h1.class('text-2xl font-semibold tracking-wide text-gray-100').children('Settings'),
        h.p.class('mt-1 font-mono text-xs text-gray-600').children('Website globals'),
      ),
      h.section.children(
        h.div.class('mb-3').children(
          h.h2.class('m-0 text-sm font-semibold uppercase tracking-wide text-gray-400').children('Website'),
          h.p.class('mt-1 text-xs text-gray-600').children('Exported page metadata shared by every scene.'),
        ),
        ProjectSettingsForm(h, {
          key: 'form',
          props: {
            initialFavicon: project.web?.favicon ?? '',
            initialTitle: project.web?.title ?? project.name ?? '',
            projectId,
          },
        }),
      ),
    ),
  )

export const ProjectSettingsPageNoDeps = Html.component({
  name: 'ProjectSettingsPage',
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
      onSuccess: ({ value }) => ProjectSettingsView(h, h.props.projectId, value),
    }),
})

export const ProjectSettingsPage = ProjectSettingsPageNoDeps.pipe(Component.provide(GetProject.layer.pipe(Layer.provide(SceneApi.layer))))
