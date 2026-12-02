/** The Add Reference form of the screen breakdown: a name and a source image, then the new screen's tree opens. */
import { Command, Component, UiSchema } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Effect, Layer, Schema } from 'effect'
import { ExtractionTag } from '../../../../queries/tags'
import { SceneApi, projectApi } from '../../../../shared/api'
import { failureOr } from '../../_components/failure'
import { AppNavigation } from '../../navigation'

export const CreateScreenFormMessage = UiSchema.TaggedEnum({
  UpdatedName: { value: Schema.String },
  ChoseSource: { files: Schema.Array(Schema.instanceOf(File)) },
  SubmittedForm: {},
  SucceededCreateScreen: { id: Schema.String },
  FailedCreateScreen: { message: Schema.String },
})

const Created = Schema.Struct({ id: Schema.String })

/** POST the source image as a new reference screen. */
export class CreateScreen extends Command.Service<CreateScreen>()('scene-engine/CreateScreen', {
  args: { projectId: Schema.String, name: Schema.String, file: Schema.instanceOf(File) },
  success: CreateScreenFormMessage,
  invalidates: () => [ExtractionTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* SceneApi
      return ({ projectId, name, file }) => {
        const form = new FormData()
        form.set('name', name)
        form.set('source', file)
        return api.sendBody(Created, 'POST', projectApi(projectId, '/helpers/asset-extraction/screens'), form).pipe(
          Effect.match({
            onSuccess: ({ id }) => CreateScreenFormMessage.SucceededCreateScreen({ id }),
            onFailure: (error) => CreateScreenFormMessage.FailedCreateScreen({ message: failureOr(error, 'Screen creation failed.') }),
          }),
        )
      }
    }),
  )
}

export const CreateScreenFormNoDeps = Html.component({
  name: 'CreateScreenForm',
  props: Schema.Struct({ projectId: Schema.String }),
  model: Schema.Struct({
    name: Schema.String,
    /** The chosen source image. A File is not plain data; the form holds it until submit, as the old form's state did. */
    file: Schema.NullOr(Schema.instanceOf(File)),
    pending: Schema.Boolean,
    error: Schema.NullOr(Schema.String),
  }),
  message: CreateScreenFormMessage,
}).make({
  init: () => ({ name: '', file: null, pending: false, error: null }),
  update: {
    UpdatedName: ($, { value }) => $.evolve({ name: value }),
    ChoseSource: ($, { files }) => $.evolve({ file: files[0] ?? null }),
    SubmittedForm: ($) =>
      $.model.file === null
        ? $.model
        : $.evolve({ pending: true, error: null }).run(CreateScreen.make({ projectId: $.props.projectId, name: $.model.name, file: $.model.file })),
    SucceededCreateScreen: ($, { id }) =>
      $.evolve({ pending: false }).run(
        AppNavigation.ScreenWorkspace.push({ params: { projectId: $.props.projectId, screenId: id } }).pipe(Command.asNoop),
      ),
    FailedCreateScreen: ($, { message }) => $.evolve({ pending: false, error: message }),
  },
  view: (h, model) =>
    h.form
      .class('form')
      .on('submit', CreateScreenFormMessage.SubmittedForm())
      .children(
        h.div.class('field').children(
          h.label.class('label').attr('for', 'screen-name').children('Screen name'),
          h.input
            .attr('id', 'screen-name')
            .class('input')
            .value(model.name)
            .on('input', ({ value }) => CreateScreenFormMessage.UpdatedName({ value }))
            .attr('placeholder', 'Main Menu 1'),
        ),
        h.div.class('field').children(
          h.label.class('label').attr('for', 'screen-source').children('Source image'),
          h.input
            .attr('id', 'screen-source')
            .class('file-input')
            .attr('type', 'file')
            .attr('accept', 'image/png,image/jpeg,image/webp')
            .on('change', ({ files }) => CreateScreenFormMessage.ChoseSource({ files })),
          h.p.class('help').children('This becomes the root node for the screen decomposition tree.'),
        ),
        model.error ? h.p.class('error').children(model.error) : null,
        h.button
          .class('button primary')
          .disabled(model.pending || !model.name.trim() || model.file === null)
          .attr('type', 'submit')
          .children(model.pending ? 'Adding...' : 'Add Screen'),
      ),
})

export const CreateScreenForm = CreateScreenFormNoDeps.pipe(Component.provide(CreateScreen.layer.pipe(Layer.provide(SceneApi.layer))))
