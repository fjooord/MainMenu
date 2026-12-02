import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { Story } from '@effect/ui/testing'
import { Effect, type Scope } from 'effect'
import { ProjectAssetUploadFormMessage as M, ProjectAssetUploadFormNoDeps, UploadProjectAsset } from './ProjectAssetUploadForm'

const run = <A>(story: Effect.Effect<A, never, Scope.Scope>) => Effect.runPromise(Effect.scoped(story))

describe('ProjectAssetUploadForm', () => {
  test('a chosen file suggests its type and label, and an upload reports its id', () =>
    run(
      Effect.gen(function* () {
        const file = new File(['x'], 'title_screen-bg.webp', { type: 'image/webp' })
        const s = yield* Story.make(ProjectAssetUploadFormNoDeps, { projectId: 'demo' })
        s.send(M.ChoseFile({ files: [file] }))
        assert.deepStrictEqual([s.model.type, s.model.label], ['image', 'title screen bg'])
        s.send(M.SubmittedForm()).expectExact(UploadProjectAsset)
        assert.deepStrictEqual(s.pending.at(-1)?.command.args, { projectId: 'demo', file, type: 'image', label: 'title screen bg' })
        s.resolve(UploadProjectAsset, M.SucceededUpload({ id: 'title-screen-bg' }))
        assert.deepStrictEqual([s.model.status, s.model.message], ['success', 'Uploaded title-screen-bg to demo'])
      }),
    ))

  test('keeps a typed label, takes only known types, and needs a file and a type to upload', () =>
    run(
      Effect.gen(function* () {
        const s = yield* Story.make(ProjectAssetUploadFormNoDeps, { projectId: 'demo' })
        s.send(M.UpdatedLabel({ value: 'logo' })).send(M.ChoseType({ value: 'audio' })).send(M.ChoseType({ value: 'nope' }))
        assert.deepStrictEqual([s.model.label, s.model.type], ['logo', 'audio'])
        s.send(M.SubmittedForm())
        assert.strictEqual(s.pending.length, 0)
        s.send(M.ChoseFile({ files: [new File(['x'], 'theme.mp3', { type: 'audio/mpeg' })] }))
        assert.strictEqual(s.model.label, 'logo')
      }),
    ))
})
