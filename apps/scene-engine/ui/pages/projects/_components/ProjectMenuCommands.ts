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
import { MenuCommand } from '../../../editor/domain/agent'
import { DesktopBridge } from '../../../shared/DesktopBridge'
import { AppNavigation } from '../navigation'

export const ProjectMenuCommandsMessage = UiSchema.TaggedEnum({
  ChoseMenuCommand: { command: MenuCommand },
  FailedProjectAction: { message: Schema.String },
})

/** A failed export or deploy, with the text the old alert showed. */
class ProjectActionFailed extends Schema.TaggedError<ProjectActionFailed>()('ProjectActionFailed', { message: Schema.String }) {}

const attempt = <A>(run: (signal: AbortSignal) => Promise<A>, fallback: string) =>
  Effect.tryPromise({
    try: run,
    catch: (cause) => new ProjectActionFailed({ message: cause instanceof Error ? cause.message : fallback }),
  })

const reportFailure = Effect.match({
  onSuccess: () => Component.noop,
  onFailure: ({ message }: ProjectActionFailed) => ProjectMenuCommandsMessage.FailedProjectAction({ message }),
})

/** The file name of a Content-Disposition header, as the old export read it. */
const fileNameOf = (header: string | null, projectId: string) => header?.match(/filename="?([^"]+)"?/i)?.[1] ?? `${projectId}.zip`

/** POST /api/export: the project zip, handed to the browser as a download. */
export const ExportProject = Command.make('scene-engine/ExportProject', { args: { projectId: Schema.String } }, ({ projectId }) =>
  Effect.gen(function* () {
    const res = yield* attempt((signal) => fetch(`/api/export?project=${encodeURIComponent(projectId)}`, { method: 'POST', signal }), 'Export failed')
    if (!res.ok) {
      const text = yield* attempt(() => res.text(), 'Export failed')
      return yield* new ProjectActionFailed({ message: `Export failed: ${res.status} ${text}` })
    }
    const blob = yield* attempt(() => res.blob(), 'Export failed')
    yield* HtmlFiles.download(new File([blob], fileNameOf(res.headers.get('Content-Disposition'), projectId), { type: blob.type }))
  }).pipe(reportFailure),
)

const DeployAnswer = Schema.Struct({ error: Schema.optionalKey(Schema.String) })
const decodeDeployAnswer = Schema.decodeUnknownOption(Schema.fromJsonString(DeployAnswer))

/** POST /api/projects/:projectId/deploy after the user confirms. */
export const DeployProject = Command.make('scene-engine/DeployProject', { args: { projectId: Schema.String } }, ({ projectId }) =>
  Effect.gen(function* () {
    const confirmed = yield* Effect.sync(() => window.confirm('Commit and push the saved project workspace for deployment?'))
    if (!confirmed) return
    const res = yield* attempt(
      (signal) =>
        fetch(`/api/projects/${encodeURIComponent(projectId)}/deploy`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
          signal,
        }),
      'Deploy failed',
    )
    if (res.ok) return
    const answer = decodeDeployAnswer(yield* attempt(() => res.text(), 'Deploy failed'))
    const error = answer._tag === 'Some' ? answer.value.error : undefined
    return yield* new ProjectActionFailed({ message: error ?? `Deploy failed: ${res.status}` })
  }).pipe(reportFailure),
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
      DesktopBridge.use((bridge) => Effect.succeed(bridge.commands)).pipe(
        Stream.unwrap,
        Stream.map((command) => ProjectMenuCommandsMessage.ChoseMenuCommand({ command })),
      ),
    ),
  ],
  view: () => View.text(''),
})

export const ProjectMenuCommands = ProjectMenuCommandsNoDeps.pipe(Component.provide(Layer.mergeAll(DesktopBridge.layer)))
