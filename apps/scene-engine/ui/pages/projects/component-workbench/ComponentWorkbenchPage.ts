/** The component workbench at /projects/:projectId/component-workbench: the project's component modules. */
import { Component, View } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Layer, Schema } from 'effect'
import { AsyncResult } from 'effect/reactivity'
import type { ComponentWorkbenchPageData } from '@/types/wire'
import { NotFound } from '../../../components/NotFound'
import { GetComponentWorkbenchPage } from '../../../queries/GetComponentWorkbenchPage'
import { SceneApi } from '../../../shared/api'
import { ProjectMenuCommands } from '../_components/ProjectMenuCommands'

const Stage = <M>(h: Html.H<M>, eyebrow: string, title: string, text: string) =>
  h.div.key(eyebrow).class('border-y border-[#242424] py-4').children(
    h.p.class('m-0 font-mono text-[11px] uppercase tracking-wide text-gray-500').children(eyebrow),
    h.p.class('mt-2 text-sm font-medium text-gray-100').children(title),
    h.p.class('mt-1 text-sm leading-6 text-gray-500').children(text),
  )

const ComponentWorkbenchView = <M>(h: Html.H<M>, projectId: string, { project, components }: ComponentWorkbenchPageData) =>
  h.main.class('min-h-[100dvh] bg-[#111] px-6 py-7 text-gray-300').children(
    ProjectMenuCommands(h, { key: 'menu', props: { projectId } }),
    h.div.class('mx-auto max-w-6xl').children(
      h.header.class('mb-6 flex flex-wrap items-start justify-between gap-4 border-b border-[#2a2a2a] pb-5').children(
        h.div.children(
          h.a
            .attr('href', `/projects/${encodeURIComponent(projectId)}`)
            .class('mb-2 block text-xs text-gray-500 no-underline hover:text-gray-300')
            .children('Project'),
          h.h1.class('text-2xl font-semibold tracking-wide text-gray-100').children('Component Workbench'),
          h.p.class('mt-1 text-sm text-gray-500').children('Build reusable UI units between atomic assets and full scenes.'),
        ),
        h.a
          .attr('href', `/editor?project=${encodeURIComponent(projectId)}&scene=${encodeURIComponent(project.entry)}`)
          .class('rounded-sm border border-[#444] bg-[#202020] px-3 py-1.5 text-xs text-gray-200 no-underline hover:bg-[#2a2a2a] active:translate-y-px')
          .children('Scene Editor'),
      ),
      h.div.class('mb-7 grid gap-4 lg:grid-cols-[1fr_1fr_1fr]').children(
        Stage(h, 'Input', 'Project Assets', 'Images, glyphs, type, audio, and published SVG/CSS assets.'),
        Stage(h, 'Workbench', 'Reusable Component', 'Layout, states, variants, properties, and interaction bindings.'),
        Stage(h, 'Output', 'Scene-Ready Unit', 'Menu items, panels, selectors, lockups, and grouped controls.'),
      ),
      h.section.children(
        h.h2.class('mb-3 text-sm font-semibold uppercase tracking-wide text-gray-400').children('Component Modules'),
        components.length === 0
          ? h.div.class('border-y border-[#242424] py-8 text-sm text-gray-500').children('No component modules are registered for this project yet.')
          : h.div.class('divide-y divide-[#242424] border-y border-[#242424]').children(
              components.map((component) =>
                h.div.key(component.id).class('grid gap-3 py-4 md:grid-cols-[1fr_auto] md:items-center').children(
                  h.div.class('min-w-0').children(
                    h.p.class('m-0 truncate text-sm font-medium text-gray-100').children(component.label),
                    h.p.class('mt-1 truncate font-mono text-xs text-gray-600').children(component.id),
                    h.p.class('mt-1 truncate font-mono text-[11px] text-gray-600').children(component.dir),
                  ),
                  h.span.class('rounded-sm border border-[#333] bg-[#222] px-2.5 py-1 text-xs text-gray-200').children('Component'),
                ),
              ),
            ),
      ),
    ),
  )

export const ComponentWorkbenchPageNoDeps = Html.component({
  name: 'ComponentWorkbenchPage',
  props: Schema.Struct({ projectId: Schema.String }),
  model: Schema.Null,
  message: Schema.Never,
  queries: { page: { query: GetComponentWorkbenchPage, args: ({ props }) => ({ projectId: props.projectId }) } },
}).make({
  init: () => null,
  update: {},
  view: (h) =>
    AsyncResult.match(h.queries.page, {
      onInitial: () => View.text(''),
      onFailure: () => NotFound(h),
      onSuccess: ({ value }) => ComponentWorkbenchView(h, h.props.projectId, value),
    }),
})

export const ComponentWorkbenchPage = ComponentWorkbenchPageNoDeps.pipe(
  Component.provide(GetComponentWorkbenchPage.layer.pipe(Layer.provide(SceneApi.layer))),
)
