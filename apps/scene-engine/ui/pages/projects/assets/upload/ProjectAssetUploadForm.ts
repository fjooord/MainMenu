/** The project asset upload form: a file, its label and its type, posted to /api/upload. */
import { Command, Component, UiSchema } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Effect, Layer, Schema } from 'effect'
import { ASSET_TYPES, getTypeFromMime } from '@/lib/asset-types'
import { AssetType } from '@/types/scene'
import { AssetsTag } from '../../../../queries/tags'
import { SceneApi } from '../../../../shared/api'
import { failureOr } from '../../_components/failure'

const Status = Schema.Literals(['idle', 'submitting', 'success', 'error'])

export const ProjectAssetUploadFormMessage = UiSchema.TaggedEnum({
  ChoseFile: { files: Schema.Array(Schema.instanceOf(File)) },
  UpdatedLabel: { value: Schema.String },
  ChoseType: { value: Schema.String },
  SubmittedForm: {},
  SucceededUpload: { id: Schema.String },
  FailedUpload: { message: Schema.String },
})

const Uploaded = Schema.Struct({ id: Schema.String })

/** POST /api/upload: one file into the project's assets. */
export class UploadProjectAsset extends Command.Service<UploadProjectAsset>()('scene-engine/UploadProjectAsset', {
  args: { projectId: Schema.String, file: Schema.instanceOf(File), type: AssetType, label: Schema.String },
  success: ProjectAssetUploadFormMessage,
  invalidates: () => [AssetsTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* SceneApi
      return ({ projectId, file, type, label }) => {
        const form = new FormData()
        form.append('file', file)
        form.append('type', type)
        form.append('projectId', projectId)
        if (label.trim()) form.append('label', label.trim())
        return api.sendBody(Uploaded, 'POST', '/api/upload', form).pipe(
          Effect.match({
            onSuccess: ({ id }) => ProjectAssetUploadFormMessage.SucceededUpload({ id }),
            onFailure: (error) => ProjectAssetUploadFormMessage.FailedUpload({ message: failureOr(error, 'Upload failed') }),
          }),
        )
      }
    }),
  )
}

const isAssetType = Schema.is(AssetType)

const MESSAGE_CLASS = { error: 'text-red-400', success: 'text-emerald-400', idle: 'text-gray-500', submitting: 'text-gray-500' } as const

export const ProjectAssetUploadFormNoDeps = Html.component({
  name: 'ProjectAssetUploadForm',
  props: Schema.Struct({ projectId: Schema.String }),
  model: Schema.Struct({
    /** The chosen file. A File is not plain data; the form holds it until submit, as the old form's state did. */
    file: Schema.NullOr(Schema.instanceOf(File)),
    type: Schema.Union([AssetType, Schema.Literal('')]),
    label: Schema.String,
    status: Status,
    message: Schema.String,
  }),
  message: ProjectAssetUploadFormMessage,
}).make({
  init: () => ({ file: null, type: '' as const, label: '', status: 'idle' as const, message: '' }),
  update: {
    ChoseFile: ($, { files }) => {
      const file = files[0] ?? null
      const next = $.evolve({ file, status: 'idle', message: '' })
      if (file === null) return next
      const suggested = getTypeFromMime(file.type)
      return next.evolve({
        type: suggested ?? $.model.type,
        label: $.model.label ? $.model.label : file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '),
      })
    },
    UpdatedLabel: ($, { value }) => $.evolve({ label: value }),
    ChoseType: ($, { value }) => (isAssetType(value) ? $.evolve({ type: value }) : $.model),
    SubmittedForm: ($) => {
      const { file, type, label } = $.model
      if (file === null || type === '') return $.model
      return $.evolve({ status: 'submitting', message: '' }).run(UploadProjectAsset.make({ projectId: $.props.projectId, file, type, label }))
    },
    SucceededUpload: ($, { id }) => $.evolve({ status: 'success', message: `Uploaded ${id} to ${$.props.projectId}` }),
    FailedUpload: ($, { message }) => $.evolve({ status: 'error', message }),
  },
  view: (h, model) =>
    h.form
      .on('submit', ProjectAssetUploadFormMessage.SubmittedForm())
      .class('grid gap-4 border-y border-[#242424] py-5')
      .children(
        h.label.class('grid gap-1.5 text-xs text-gray-500').children(
          'File',
          h.input
            .attr('type', 'file')
            .on('change', ({ files }) => ProjectAssetUploadFormMessage.ChoseFile({ files }))
            .class('rounded-sm border border-[#333] bg-[#1b1b1b] px-2 py-1.5 text-sm text-gray-300'),
        ),
        h.label.class('grid gap-1.5 text-xs text-gray-500').children(
          'Label',
          h.input
            .attr('type', 'text')
            .value(model.label)
            .on('input', ({ value }) => ProjectAssetUploadFormMessage.UpdatedLabel({ value }))
            .class('rounded-sm border border-[#333] bg-[#222] px-2 py-1.5 text-sm text-gray-300'),
        ),
        h.label.class('grid gap-1.5 text-xs text-gray-500').children(
          'Type',
          h.select
            .value(model.type)
            .on('change', ({ value }) => ProjectAssetUploadFormMessage.ChoseType({ value }))
            .class('rounded-sm border border-[#333] bg-[#222] px-2 py-1.5 text-sm text-gray-300')
            .children(
              h.option.attr('value', '').attr('disabled', '').children('Select type...'),
              ASSET_TYPES.map((type) => h.option.key(type).attr('value', type).children(type)),
            ),
        ),
        h.div.class(`min-h-4 text-xs ${MESSAGE_CLASS[model.status]}`).children(model.message),
        h.div.class('flex flex-wrap items-center gap-2').children(
          h.button
            .attr('type', 'submit')
            .disabled(model.file === null || model.type === '' || model.status === 'submitting')
            .class(
              'rounded-sm border border-[#2a6da3] bg-[#173247] px-3 py-1.5 text-xs text-[#cfe6ff] hover:bg-[#1d3d54] active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50',
            )
            .children(model.status === 'submitting' ? 'Uploading...' : 'Upload'),
          model.status === 'success' &&
            h.a
              .attr('href', `/projects/${encodeURIComponent(h.props.projectId)}/assets`)
              .class('text-xs text-gray-500 no-underline hover:text-gray-300')
              .children('View Assets'),
        ),
      ),
})

export const ProjectAssetUploadForm = ProjectAssetUploadFormNoDeps.pipe(
  Component.provide(UploadProjectAsset.layer.pipe(Layer.provide(SceneApi.layer))),
)
