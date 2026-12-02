import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { Component, Router } from '@effect/ui'
import { Story } from '@effect/ui/testing'
import { Effect, type Scope } from 'effect'
import { AlertFailure, DeployProject, ExportProject, ProjectMenuCommandsMessage as M, ProjectMenuCommandsNoDeps } from './ProjectMenuCommands'

const run = <A>(story: Effect.Effect<A, never, Scope.Scope>) => Effect.runPromise(Effect.scoped(story))

describe('ProjectMenuCommands', () => {
  test('runs export, deploy and open for the page project, and ignores save', () =>
    run(
      Effect.gen(function* () {
        const s = yield* Story.make(ProjectMenuCommandsNoDeps, { projectId: 'demo' })
        s.send(M.ChoseMenuCommand({ command: 'export-project' })).expectExact(ExportProject)
        assert.deepStrictEqual(s.pending.at(-1)?.command.args, { projectId: 'demo' })
        s.resolve(ExportProject, M.FailedProjectAction({ message: 'Export failed: 500 boom' })).expectExact(AlertFailure)
        s.resolve(AlertFailure, Component.noop)
        s.send(M.ChoseMenuCommand({ command: 'deploy-project' })).expectExact(DeployProject)
        s.resolve(DeployProject, Component.noop)
        s.send(M.ChoseMenuCommand({ command: 'open-project' })).expectExact(Router.Push)
        s.resolve(Router.Push, 'navigated')
        s.send(M.ChoseMenuCommand({ command: 'save-scene' }))
        assert.strictEqual(s.pending.length, 0)
      }),
    ))
})
