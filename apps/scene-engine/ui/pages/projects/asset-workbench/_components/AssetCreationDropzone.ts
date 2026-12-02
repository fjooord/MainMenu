/** The New Asset form of the asset workbench: a source image and a name, then the new item opens. */
import { Command, Component, UiSchema } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Effect, Layer, Schema } from 'effect'
import { AssetCreationsTag } from '../../../../queries/tags'
import { SceneApi, projectApi } from '../../../../shared/api'
import { AppNavigation } from '../../navigation'
import { failureOr } from '../../_components/failure'

export const AssetCreationDropzoneMessage = UiSchema.TaggedEnum({
  ChoseSource: { files: Schema.Array(Schema.instanceOf(File)) },
  UpdatedName: { value: Schema.String },
  SubmittedForm: {},
  SucceededCreateAsset: { id: Schema.String },
  FailedCreateAsset: { message: Schema.String },
})

const Created = Schema.Struct({ id: Schema.String })

/** POST the source image as a new asset workbench item. */
export class CreateAsset extends Command.Service<CreateAsset>()('scene-engine/CreateAsset', {
  args: { projectId: Schema.String, name: Schema.String, file: Schema.instanceOf(File) },
  success: AssetCreationDropzoneMessage,
  invalidates: () => [AssetCreationsTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* SceneApi
      return ({ projectId, name, file }) => {
        const form = new FormData()
        form.set('source', file)
        form.set('name', name)
        return api.sendBody(Created, 'POST', projectApi(projectId, '/helpers/asset-creation/assets'), form).pipe(
          Effect.match({
            onSuccess: ({ id }) => AssetCreationDropzoneMessage.SucceededCreateAsset({ id }),
            onFailure: (error) => AssetCreationDropzoneMessage.FailedCreateAsset({ message: failureOr(error, 'Asset setup failed.') }),
          }),
        )
      }
    }),
  )
}

export const AssetCreationDropzoneNoDeps = Html.component({
  name: 'AssetCreationDropzone',
  props: Schema.Struct({ projectId: Schema.String }),
  model: Schema.Struct({
    name: Schema.String,
    /** The chosen source image. A File is not plain data; the form holds it until submit, as the old form's state did. */
    file: Schema.NullOr(Schema.instanceOf(File)),
    pending: Schema.Boolean,
    error: Schema.NullOr(Schema.String),
  }),
  message: AssetCreationDropzoneMessage,
}).make({
  init: () => ({ name: '', file: null, pending: false, error: null }),
  update: {
    ChoseSource: ($, { files }) => {
      const file = files[0] ?? null
      return file && !$.model.name.trim()
        ? $.evolve({ file, name: file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ') })
        : $.evolve({ file })
    },
    UpdatedName: ($, { value }) => $.evolve({ name: value }),
    SubmittedForm: ($) =>
      $.model.file === null
        ? $.model
        : $.evolve({ pending: true, error: null }).run(CreateAsset.make({ projectId: $.props.projectId, name: $.model.name, file: $.model.file })),
    SucceededCreateAsset: ($, { id }) =>
      $.evolve({ pending: false }).run(
        AppNavigation.AssetWorkbenchItem.push({ params: { projectId: $.props.projectId, assetId: id } }).pipe(Command.asNoop),
      ),
    FailedCreateAsset: ($, { message }) => $.evolve({ pending: false, error: message }),
  },
  view: (h, model) =>
    h.form
      .on('submit', AssetCreationDropzoneMessage.SubmittedForm())
      .class('grid gap-4 border-y border-[#242424] py-5')
      .children(
        h.label.class('grid gap-1.5 text-xs text-gray-500').children(
          'Source image',
          h.input
            .attr('type', 'file')
            .attr('accept', 'image/png,image/jpeg,image/webp')
            .on('change', ({ files }) => AssetCreationDropzoneMessage.ChoseSource({ files }))
            .class('rounded-sm border border-[#333] bg-[#1b1b1b] px-2 py-1.5 text-sm text-gray-300'),
        ),
        h.label.class('grid gap-1.5 text-xs text-gray-500').children(
          'Name',
          h.input
            .value(model.name)
            .on('input', ({ value }) => AssetCreationDropzoneMessage.UpdatedName({ value }))
            .class('rounded-sm border border-[#333] bg-[#222] px-2 py-1.5 text-sm text-gray-300 outline-none focus:border-[#5d7790]'),
        ),
        model.error ? h.p.class('m-0 text-xs text-red-400').children(model.error) : null,
        h.button
          .attr('type', 'submit')
          .disabled(model.file === null || model.pending)
          .class(
            'rounded-sm border border-[#2a6da3] bg-[#173247] px-3 py-1.5 text-xs font-medium text-[#cfe6ff] hover:bg-[#1d3d54] active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50',
          )
          .children(model.pending ? 'Creating...' : 'Create Asset'),
      ),
})

export const AssetCreationDropzone = AssetCreationDropzoneNoDeps.pipe(Component.provide(CreateAsset.layer.pipe(Layer.provide(SceneApi.layer))))
