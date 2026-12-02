/** The project page at /projects/:projectId: its scenes, the New Scene dialog and the build flow links. */
import { Component, View } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Layer, Schema } from 'effect'
import { AsyncResult } from 'effect/reactivity'
import type { ProjectPageData } from '@/types/wire'
import { NotFound } from '../../components/NotFound'
import { GetProjectPage } from '../../queries/GetProjectPage'
import { SceneApi } from '../../shared/api'
import { CreateSceneForm } from './_components/CreateSceneForm'
import { ProjectMenuCommands } from './_components/ProjectMenuCommands'

const FLOW_LINK = 'grid gap-1 py-3 no-underline hover:bg-[#171717] md:grid-cols-[1fr_auto] md:items-center'

const ProjectView = <M>(h: Html.H<M>, projectId: string, { project, scenes }: ProjectPageData) => {
  const projectBase = `/projects/${encodeURIComponent(projectId)}`
  const flowLink = (path: string, title: string, note: string) =>
    h.a
      .key(path)
      .attr('href', `${projectBase}/${path}`)
      .class(FLOW_LINK)
      .children(h.span.class('text-sm font-medium text-gray-100').children(title), h.span.class('font-mono text-xs text-gray-600').children(note))
  return h.main.class('min-h-[100dvh] bg-[#111] px-6 py-7 text-gray-300').children(
    ProjectMenuCommands(h, { key: 'menu', props: { projectId } }),
    h.div.class('mx-auto max-w-6xl').children(
      h.header.class('mb-6 border-b border-[#2a2a2a] pb-5').children(
        h.div.children(
          h.a.attr('href', '/').class('mb-2 block text-xs text-gray-500 no-underline hover:text-gray-300').children('Workspace'),
          h.h1.class('text-2xl font-semibold tracking-wide text-gray-100').children(project.name ?? projectId),
          h.p.class('mt-1 font-mono text-xs text-gray-600').children(projectId, ' / entry ', project.entry),
        ),
      ),
      h.div.class('grid gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(320px,0.9fr)]').children(
        h.section.children(
          h.div.class('mb-3 grid gap-3 border-b border-[#242424] pb-3 md:grid-cols-[1fr_auto] md:items-end').children(
            h.div.children(
              h.h2.class('m-0 text-sm font-semibold uppercase tracking-wide text-gray-400').children('Scenes'),
              h.p.class('mt-1 text-xs text-gray-600').children('Full screens in this project.'),
            ),
            CreateSceneForm(h, { key: 'create-scene', props: { projectId } }),
          ),
          scenes.length === 0
            ? h.p.class('border-y border-[#242424] py-5 text-sm text-gray-500').children('No scenes found in this project workspace.')
            : h.div.class('divide-y divide-[#242424] border-y border-[#242424]').children(
                scenes.map((scene) =>
                  h.div.key(scene.id).class('grid gap-3 py-4 md:grid-cols-[1fr_auto] md:items-center').children(
                    h.div.class('min-w-0').children(
                      h.div.class('flex flex-wrap items-center gap-2').children(
                        h.p.class('m-0 text-sm font-medium text-gray-100').children(scene.name),
                        scene.isEntry &&
                          h.span
                            .class(
                              'rounded-sm border border-[#2a6da3] bg-[#173247] px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wide text-[#cfe6ff]',
                            )
                            .children('Entry'),
                      ),
                      h.p
                        .class('mt-1 font-mono text-xs text-gray-600')
                        .children(scene.id, ' / ', String(scene.objectCount), ' object', scene.objectCount !== 1 ? 's' : ''),
                    ),
                    h.div.class('flex flex-wrap items-center gap-2').children(
                      h.a
                        .attr(
                          'href',
                          `/scenes/${encodeURIComponent(scene.id)}?project=${encodeURIComponent(projectId)}&returnTo=${encodeURIComponent(`/projects/${projectId}`)}`,
                        )
                        .class(
                          'rounded-sm border border-[#333] bg-[#222] px-2.5 py-1 text-xs text-gray-200 no-underline hover:bg-[#2b2b2b] active:translate-y-px',
                        )
                        .children('Preview'),
                      h.a
                        .attr('href', `/editor?project=${encodeURIComponent(projectId)}&scene=${encodeURIComponent(scene.id)}`)
                        .class(
                          'rounded-sm border border-[#2a6da3] bg-[#173247] px-2.5 py-1 text-xs text-[#cfe6ff] no-underline hover:bg-[#1d3d54] active:translate-y-px',
                        )
                        .children('Edit'),
                    ),
                  ),
                ),
              ),
        ),
        h.aside.class('grid gap-8').children(
          h.section.children(
            h.h2.class('mb-3 text-sm font-semibold uppercase tracking-wide text-gray-400').children('Build Flow'),
            h.div.class('divide-y divide-[#242424] border-y border-[#242424]').children(
              flowLink('screen-breakdown', 'Screen Breakdown', 'Reference to pieces'),
              flowLink('asset-workbench', 'Asset Workbench', 'Piece to asset'),
              flowLink('component-workbench', 'Component Workbench', 'Assets to UI units'),
              flowLink('assets', 'Assets', 'Project library'),
            ),
          ),
        ),
      ),
    ),
  )
}

export const ProjectPageNoDeps = Html.component({
  name: 'ProjectPage',
  props: Schema.Struct({ projectId: Schema.String }),
  model: Schema.Null,
  message: Schema.Never,
  queries: { page: { query: GetProjectPage, args: ({ props }) => ({ projectId: props.projectId }) } },
}).make({
  init: () => null,
  update: {},
  view: (h) =>
    AsyncResult.match(h.queries.page, {
      onInitial: () => View.text(''),
      onFailure: () => NotFound(h),
      onSuccess: ({ value }) => ProjectView(h, h.props.projectId, value),
    }),
})

export const ProjectPage = ProjectPageNoDeps.pipe(Component.provide(GetProjectPage.layer.pipe(Layer.provide(SceneApi.layer))))
