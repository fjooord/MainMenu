/**
 * The New Scene button and its dialog: a blank scene opens in the editor, and
 * a scene from an image opens its new screen breakdown.
 */
import { Command, Component, UiSchema } from '@effect/ui'
import { Html, HtmlCommand, HtmlSubscription } from '@effect/ui/html'
import { Effect, Layer, Schema } from 'effect'
import { ScenesTag, ExtractionTag } from '../../../queries/tags'
import { SceneApi, projectApi } from '../../../shared/api'
import { AppNavigation } from '../navigation'
import { failureText } from './failure'

const CreateMode = Schema.Literals(['blank', 'image'])
type CreateMode = typeof CreateMode.Type

export const CreateSceneFormMessage = UiSchema.TaggedEnum({
  ClickedNewScene: {},
  ClickedClose: {},
  PressedEscape: {},
  ClickedMode: { mode: CreateMode },
  UpdatedName: { value: Schema.String },
  ChoseImage: { files: Schema.Array(Schema.instanceOf(File)) },
  SubmittedForm: {},
  SucceededCreateScene: { id: Schema.String },
  SucceededCreateBreakdown: { id: Schema.String },
  FailedCreate: { message: Schema.String },
})

const Created = Schema.Struct({ id: Schema.String })

/** POST /api/scenes?project=: a blank scene. */
export class CreateBlankScene extends Command.Service<CreateBlankScene>()('scene-engine/CreateBlankScene', {
  args: { projectId: Schema.String, name: Schema.String },
  success: CreateSceneFormMessage,
  invalidates: () => [ScenesTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* SceneApi
      return ({ projectId, name }) =>
        api.send(Created, 'POST', `/api/scenes?project=${encodeURIComponent(projectId)}`, { name }).pipe(
          Effect.match({
            onSuccess: ({ id }) => CreateSceneFormMessage.SucceededCreateScene({ id }),
            onFailure: (error) => CreateSceneFormMessage.FailedCreate({ message: failureText(error, 'Create scene failed') }),
          }),
        )
    }),
  )
}

/** POST the image as a new reference screen of the project's screen breakdown. */
export class CreateImageBreakdown extends Command.Service<CreateImageBreakdown>()('scene-engine/CreateImageBreakdown', {
  args: { projectId: Schema.String, name: Schema.String, file: Schema.instanceOf(File) },
  success: CreateSceneFormMessage,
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
            onSuccess: ({ id }) => CreateSceneFormMessage.SucceededCreateBreakdown({ id }),
            onFailure: (error) => CreateSceneFormMessage.FailedCreate({ message: failureText(error, 'Reference creation failed') }),
          }),
        )
      }
    }),
  )
}

const CreateSceneFormModel = Schema.Struct({
  open: Schema.Boolean,
  mode: CreateMode,
  name: Schema.String,
  /** The chosen source image. A File is not plain data; the form holds it until submit, as the old form's state did. */
  file: Schema.NullOr(Schema.instanceOf(File)),
  pending: Schema.Boolean,
  error: Schema.NullOr(Schema.String),
})

const NameInput = Html.ref('CreateSceneForm.name', 'input')

const closed = { open: false, name: '', file: null, mode: 'blank', error: null } as const

const modeClass = (active: boolean) =>
  active
    ? 'rounded-sm bg-[#2d4154] px-3 py-2 text-xs font-semibold text-[#e5f3ff]'
    : 'rounded-sm px-3 py-2 text-xs font-semibold text-gray-400 hover:bg-[#3b3f44]'

export const CreateSceneFormNoDeps = Html.component({
  name: 'CreateSceneForm',
  props: Schema.Struct({ projectId: Schema.String }),
  model: CreateSceneFormModel,
  message: CreateSceneFormMessage,
}).make({
  init: () => ({ open: false, mode: 'blank' as const, name: '', file: null, pending: false, error: null }),
  update: {
    ClickedNewScene: ($) => $.evolve({ open: true }).run(HtmlCommand.focus(NameInput, () => Component.noop)),
    ClickedClose: ($) => ($.model.pending ? $.model : $.evolve(closed)),
    PressedEscape: ($) => ($.model.pending ? $.model : $.evolve(closed)),
    ClickedMode: ($, { mode }) => $.evolve({ mode, error: null }),
    UpdatedName: ($, { value }) => $.evolve({ name: value }),
    ChoseImage: ($, { files }) => $.evolve({ file: files[0] ?? null }),
    SubmittedForm: ($) => {
      const name = $.model.name.trim()
      if (!name || $.model.pending) return $.model
      const projectId = $.props.projectId
      if ($.model.mode === 'blank') {
        return $.evolve({ pending: true, error: null }).run(CreateBlankScene.make({ projectId, name }))
      }
      if ($.model.file === null) return $.evolve({ error: 'Source image is required.' })
      return $.evolve({ pending: true, error: null }).run(CreateImageBreakdown.make({ projectId, name, file: $.model.file }))
    },
    SucceededCreateScene: ($, { id }) =>
      $.evolve({ pending: false }).run(
        AppNavigation.Editor.push({ search: { project: $.props.projectId, scene: id } }).pipe(Command.asNoop),
      ),
    SucceededCreateBreakdown: ($, { id }) =>
      $.evolve({ pending: false }).run(
        AppNavigation.ScreenWorkspace.push({ params: { projectId: $.props.projectId, screenId: id } }).pipe(Command.asNoop),
      ),
    FailedCreate: ($, { message }) => $.evolve({ pending: false, error: message }),
  },
  subscriptions: ({ model }) => [
    model.open &&
      HtmlSubscription.onDocument('keydown', ({ key }) => (key === 'Escape' ? CreateSceneFormMessage.PressedEscape() : undefined)),
  ],
  view: (h, model) => {
    const { mode, pending } = model
    const submitDisabled = pending || !model.name.trim() || (mode === 'image' && model.file === null)
    // One root for the button and its dialog: display: contents keeps both in the header grid as React's fragment did.
    return h.div.class('contents').children(
      h.button
        .attr('aria-label', 'New scene')
        .class(
          'inline-flex min-h-8 items-center gap-2 rounded-sm border border-[#2a6da3] bg-[#173247] px-3 py-1 text-xs font-semibold text-[#cfe6ff] transition hover:bg-[#1d3d54] active:translate-y-px',
        )
        .on('click', CreateSceneFormMessage.ClickedNewScene())
        .attr('title', 'New scene')
        .attr('type', 'button')
        .children(h.span.class('text-base leading-none').children('+'), h.span.children('New Scene')),
      model.open &&
        h.div.class('fixed inset-0 z-20 grid place-items-center px-4 py-6').children(
          h.button
            .attr('aria-label', 'Close new scene dialog')
            .class('absolute inset-0 bg-[#17191c]/80')
            .on('click', CreateSceneFormMessage.ClickedClose())
            .attr('type', 'button'),
          h.form
            .attr('aria-modal', 'true')
            .class(
              'relative grid w-full max-w-[520px] gap-4 rounded-md border border-[#454a50] bg-[#303338] p-4 text-gray-300 shadow-[0_20px_48px_rgba(0,0,0,0.36)]',
            )
            .on('submit', CreateSceneFormMessage.SubmittedForm())
            .attr('role', 'dialog')
            .children(
              h.div.class('flex min-w-0 items-start justify-between gap-3 border-b border-[#454a50] pb-3').children(
                h.div.class('min-w-0').children(
                  h.p.class('m-0 text-sm font-semibold text-gray-100').children('New Scene'),
                  h.p.class('mt-1 font-mono text-xs text-gray-600').children(h.props.projectId),
                ),
                h.button
                  .attr('aria-label', 'Close')
                  .class(
                    'grid h-7 w-7 shrink-0 place-items-center rounded-sm border border-[#454a50] bg-[#2a2d31] text-sm text-gray-300 transition hover:bg-[#3b3f44] active:translate-y-px',
                  )
                  .on('click', CreateSceneFormMessage.ClickedClose())
                  .attr('type', 'button')
                  .children('x'),
              ),
              h.div.class('grid grid-cols-2 gap-1 rounded-sm border border-[#454a50] bg-[#272a2e] p-1').children(
                h.button
                  .class(modeClass(mode === 'blank'))
                  .on('click', CreateSceneFormMessage.ClickedMode({ mode: 'blank' }))
                  .attr('type', 'button')
                  .children('Blank'),
                h.button
                  .class(modeClass(mode === 'image'))
                  .on('click', CreateSceneFormMessage.ClickedMode({ mode: 'image' }))
                  .attr('type', 'button')
                  .children('From Image'),
              ),
              h.label.class('grid gap-1 text-xs font-medium text-gray-400').attr('for', 'create-scene-name').children(
                mode === 'blank' ? 'Scene name' : 'Reference name',
                h.input
                  .ref(NameInput)
                  .class(
                    'min-h-8 rounded-sm border border-[#333] bg-[#202020] px-2.5 py-1 text-sm text-gray-100 outline-none transition focus:border-[#5d9bd7]',
                  )
                  .attr('id', 'create-scene-name')
                  .attr('name', 'name')
                  .on('input', ({ value }) => CreateSceneFormMessage.UpdatedName({ value }))
                  .attr('placeholder', mode === 'blank' ? 'New scene' : 'Reference screen')
                  .attr('type', 'text')
                  .value(model.name),
              ),
              mode === 'image' &&
                h.label.class('grid gap-1 text-xs font-medium text-gray-400').attr('for', 'create-scene-image').children(
                  'Source image',
                  h.input
                    .attr('accept', 'image/png,image/jpeg,image/webp')
                    .class(
                      'min-h-8 rounded-sm border border-[#333] bg-[#202020] px-2.5 py-1 text-sm text-gray-100 file:mr-3 file:rounded-sm file:border-0 file:bg-[#3b3f44] file:px-2 file:py-1 file:text-xs file:font-semibold file:text-gray-100',
                    )
                    .attr('id', 'create-scene-image')
                    .on('change', ({ files }) => CreateSceneFormMessage.ChoseImage({ files }))
                    .attr('type', 'file'),
                ),
              model.error && h.p.attr('aria-live', 'polite').class('m-0 text-xs text-[#ffb4a8]').children(model.error),
              h.div.class('flex justify-end gap-2 border-t border-[#454a50] pt-3').children(
                h.button
                  .class(
                    'min-h-8 rounded-sm border border-[#454a50] bg-[#2a2d31] px-3 py-1 text-xs font-semibold text-gray-300 transition hover:bg-[#3b3f44] active:translate-y-px',
                  )
                  .on('click', CreateSceneFormMessage.ClickedClose())
                  .attr('type', 'button')
                  .children('Cancel'),
                h.button
                  .class(
                    'min-h-8 min-w-[120px] rounded-sm border border-[#2a6da3] bg-[#173247] px-3 py-1 text-xs font-semibold text-[#cfe6ff] transition hover:bg-[#1d3d54] active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50',
                  )
                  .disabled(submitDisabled)
                  .attr('type', 'submit')
                  .children(pending ? 'Creating' : mode === 'blank' ? 'Create Scene' : 'Open Breakdown'),
              ),
            ),
        ),
    )
  },
})

export const CreateSceneForm = CreateSceneFormNoDeps.pipe(
  Component.provide(Layer.mergeAll(CreateBlankScene.layer, CreateImageBreakdown.layer).pipe(Layer.provide(SceneApi.layer))),
)
