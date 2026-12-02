/** The dashboard at /: every catalog project, with Preview and Open links. */
import { Component, View } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Layer, Schema } from 'effect'
import { AsyncResult } from 'effect/reactivity'
import type { WorkspaceOverview } from '@/types/wire'
import { GetWorkspace } from '../../queries/GetWorkspace'
import { SceneApi } from '../../shared/api'

const DashboardView = <M>(h: Html.H<M>, { projects, diagnostics }: WorkspaceOverview) =>
  h.main.class('min-h-[100dvh] bg-[#111] px-6 py-7 text-gray-300').children(
    h.div.class('mx-auto max-w-5xl').children(
      h.header.class('mb-7 border-b border-[#2a2a2a] pb-5').children(
        h.h1.class('text-2xl font-semibold tracking-wide text-gray-100').children('Projects'),
        h.p.class('mt-1 text-sm text-gray-500').children('Open a project to work with scenes, assets, and helper tools.'),
      ),
      diagnostics.length > 0
        ? h.div.class('mb-4 border-y border-[#3a2f1f] py-3 text-xs text-amber-300').children(
            diagnostics.map((item) =>
              h.p.key(`${item.code}-${item.projectId ?? item.message}`).class('m-0 py-0.5').children(
                h.span.class('font-mono uppercase text-amber-500').children(item.level),
                ' ',
                item.message,
              ),
            ),
          )
        : null,
      projects.length === 0
        ? h.div.class('border-y border-[#242424] py-6 text-sm text-gray-500').children('No projects found.')
        : h.div.class('divide-y divide-[#242424] border-y border-[#242424]').children(
            projects.map((project) =>
              h.div.key(project.id).class('grid gap-3 py-4 md:grid-cols-[1fr_auto] md:items-center').children(
                h.div.class('min-w-0').children(
                  h.div.class('flex flex-wrap items-center gap-2').children(
                    h.p.class('m-0 truncate text-sm font-medium text-gray-100').children(project.name),
                    h.span
                      .class('rounded-sm border border-[#2a6da3] px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wide text-[#8fc6f2]')
                      .children('Catalog'),
                  ),
                  h.p.class('mt-1 font-mono text-xs text-gray-600').children(project.id, ' / entry ', project.entry),
                ),
                h.div.class('flex flex-wrap items-center gap-2').children(
                  h.a
                    .attr('href', `/scenes/${encodeURIComponent(project.entry)}?project=${encodeURIComponent(project.id)}&returnTo=${encodeURIComponent('/')}`)
                    .class('rounded-sm border border-[#333] bg-[#222] px-2.5 py-1 text-xs text-gray-200 no-underline hover:bg-[#2b2b2b] active:translate-y-px')
                    .children('Preview'),
                  h.a
                    .attr('href', `/projects/${encodeURIComponent(project.id)}`)
                    .class('rounded-sm border border-[#2a6da3] bg-[#173247] px-2.5 py-1 text-xs text-[#cfe6ff] no-underline hover:bg-[#1d3d54] active:translate-y-px')
                    .children('Open'),
                ),
              ),
            ),
          ),
    ),
  )

export const DashboardPageNoDeps = Html.component({
  name: 'DashboardPage',
  model: Schema.Null,
  message: Schema.Never,
  queries: { workspace: { query: GetWorkspace, args: () => ({}) } },
}).make({
  init: () => null,
  update: {},
  view: (h) =>
    AsyncResult.match(h.queries.workspace, {
      onInitial: () => View.text(''),
      onFailure: () => DashboardView(h, { projects: [], diagnostics: [] }),
      onSuccess: ({ value }) => DashboardView(h, value),
    }),
})

export const DashboardPage = DashboardPageNoDeps.pipe(Component.provide(GetWorkspace.layer.pipe(Layer.provide(SceneApi.layer))))
