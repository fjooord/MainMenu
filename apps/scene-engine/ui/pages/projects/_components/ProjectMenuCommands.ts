/**
 * The desktop menu's project commands while a project page shows: Export
 * downloads the project zip, Deploy commits and pushes the saved workspace
 * after a confirm, Open Project opens the project page. It draws nothing.
 * The old project layout rendered it around every project page; each project
 * page now renders it.
 */
import { Command, Component, Subscription, UiSchema, View } from '@effect/ui'
import { Html, HtmlFiles } from '@effect/ui/html'
import { Effect, Layer, Schema, Stream } from 'effect'
import { MainMenuCommand, MainMenuCommands } from '../../../shared/main-menu-commands'
import { AppNavigation } from '../navigation'

export const ProjectMenuCommandsMessage = UiSchema.TaggedEnum({
  ChoseMenuCommand: { command: MainMenuCommand },
  FailedProjectAction: { message: Schema.String },
})

const failure = (cause: unknown, fallback: string) => (cause instanceof Error ? cause.message : fallback)

/** The file name of a Content-Disposition header, as the old export read it. */
const fileNameOf = (header: string | null, projectId: string) => header?.match(/filename="?([^"]+)"?/i)?.[1] ?? `${projectId}.zip`

/** POST /api/export: the project zip, handed to the browser as a download. */
export const ExportProject = Command.make('scene-engine/ExportProject', { args: { projectId: Schema.String } }, ({ projectId }) =>
  Effect.tryPromise({
    try: async (signal) => {
      const res = await fetch(`/api/export?project=${encodeURIComponent(projectId)}`, { method: 'POST', signal })
      if (!res.ok) throw new Error(`Export failed: ${res.status} ${await res.text()}`)
      const blob = await res.blob()
      return new File([blob], fileNameOf(res.headers.get('Content-Disposition'), projectId), { type: blob.type })
    },
    catch: (cause) => failure(cause, 'Export failed'),
  }).pipe(
    Effect.flatMap(HtmlFiles.download),
    Effect.match({
      onSuccess: () => Component.noop,
      onFailure: (message) => ProjectMenuCommandsMessage.FailedProjectAction({ message }),
    }),
  ),
)

/** POST /api/projects/:projectId/deploy after the user confirms. */
export const DeployProject = Command.make('scene-engine/DeployProject', { args: { projectId: Schema.String } }, ({ projectId }) =>
  Effect.gen(function* () {
    const confirmed = yield* Effect.sync(() => window.confirm('Commit and push the saved project workspace for deployment?'))
    if (!confirmed) return Component.noop
    return yield* Effect.tryPromise({
      try: async (signal) => {
        const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/deploy`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
          signal,
        })
        const json: { error?: unknown } = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(typeof json.error === 'string' ? json.error : `Deploy failed: ${res.status}`)
      },
      catch: (cause) => failure(cause, 'Deploy failed'),
    }).pipe(
      Effect.match({
        onSuccess: () => Component.noop,
        onFailure: (message) => ProjectMenuCommandsMessage.FailedProjectAction({ message }),
      }),
    )
  }),
)

/** The old code showed a failed export or deploy in an alert. */
export const AlertFailure = Command.make('scene-engine/AlertFailure', { args: { message: Schema.String } }, ({ message }) =>
  Effect.sync(() => window.alert(message)).pipe(Effect.as(Component.noop)),
)

export const ProjectMenuCommandsNoDeps = Html.component({
  name: 'ProjectMenuCommands',
  props: Schema.Struct({ projectId: Schema.String }),
  model: Schema.Null,
  message: ProjectMenuCommandsMessage,
}).make({
  init: () => null,
  update: {
    ChoseMenuCommand: ($, { command }) => {
      const projectId = $.props.projectId
      switch (command) {
        case 'export-project':
          return $.run(ExportProject.make({ projectId }))
        case 'deploy-project':
          return $.run(DeployProject.make({ projectId }))
        case 'open-project':
          return $.run(AppNavigation.Project.push({ params: { projectId } }).pipe(Command.asNoop))
        case 'save-scene':
          return $.model
      }
    },
    FailedProjectAction: ($, { message }) => $.run(AlertFailure.make({ message })),
  },
  subscriptions: () => [
    Subscription.make(
      'main-menu-commands',
      MainMenuCommands.use((menu) => Effect.succeed(menu.commands)).pipe(
        Stream.unwrap,
        Stream.map((command) => ProjectMenuCommandsMessage.ChoseMenuCommand({ command })),
      ),
    ),
  ],
  view: () => View.text(''),
})

export const ProjectMenuCommands = ProjectMenuCommandsNoDeps.pipe(Component.provide(Layer.mergeAll(MainMenuCommands.layer)))
