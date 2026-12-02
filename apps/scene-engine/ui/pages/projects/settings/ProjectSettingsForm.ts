/**
 * The website settings form: the browser title and the favicon, as a path or
 * an upload. A save makes GetProject stale, so the app chrome's title and
 * favicon follow at once.
 */
import { Command, Component, UiSchema } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Effect, Layer, Schema } from 'effect'
import { getTypeFromMime } from '@/lib/asset-types'
import type { AssetType } from '@/types/scene'
import { ProjectManifest } from '@/types/scene'
import { ProjectTag } from '../../../queries/tags'
import { type ApiError, SceneApi, projectApi } from '../../../shared/api'
import { failureText } from '../_components/failure'

const Status = Schema.Literals(['idle', 'submitting', 'success', 'error'])

export const ProjectSettingsFormMessage = UiSchema.TaggedEnum({
  UpdatedTitle: { value: Schema.String },
  UpdatedFavicon: { value: Schema.String },
  ChoseFavicon: { files: Schema.Array(Schema.instanceOf(File)) },
  SubmittedForm: {},
  SucceededSaveSettings: { title: Schema.String, favicon: Schema.String },
  /** `favicon` is the uploaded file's path when the upload worked and the save did not. */
  FailedSaveSettings: { message: Schema.String, favicon: Schema.NullOr(Schema.String) },
})

const Uploaded = Schema.Struct({ file: Schema.optionalKey(Schema.String) })

const typeFromFile = (file: File): AssetType => {
  const fromMime = getTypeFromMime(file.type)
  if (fromMime) return fromMime
  if (file.name.toLowerCase().endsWith('.svg')) return 'glyph'
  return 'image'
}

class SaveFailed extends Schema.TaggedError<SaveFailed>()('SaveFailed', {
  message: Schema.String,
  favicon: Schema.NullOr(Schema.String),
}) {}

/** Uploads the chosen favicon, if any, then PATCHes the project's web settings. */
export class SaveProjectSettings extends Command.Service<SaveProjectSettings>()('scene-engine/SaveProjectSettings', {
  args: { projectId: Schema.String, title: Schema.String, favicon: Schema.String, file: Schema.NullOr(Schema.instanceOf(File)) },
  success: ProjectSettingsFormMessage,
  invalidates: () => [ProjectTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* SceneApi
      const upload = (projectId: string, file: File) => {
        const form = new FormData()
        form.append('file', file)
        form.append('type', typeFromFile(file))
        form.append('projectId', projectId)
        form.append('label', 'Favicon')
        return api.sendBody(Uploaded, 'POST', '/api/upload', form).pipe(
          Effect.mapError((error: ApiError) => new SaveFailed({ message: failureText(error, 'Favicon upload failed'), favicon: null })),
          Effect.flatMap(({ file: path }) =>
            path ? Effect.succeed(path) : Effect.fail(new SaveFailed({ message: 'Favicon upload failed: 200', favicon: null })),
          ),
        )
      }
      return ({ projectId, title, favicon, file }) =>
        Effect.gen(function* () {
          const faviconPath = file === null ? favicon.trim() : yield* upload(projectId, file)
          const uploaded = file === null ? null : faviconPath
          const project = yield* api
            .send(ProjectManifest, 'PATCH', projectApi(projectId), { web: { title: title.trim(), favicon: faviconPath.trim() } })
            .pipe(Effect.mapError((error) => new SaveFailed({ message: failureText(error, 'Settings save failed'), favicon: uploaded })))
          return ProjectSettingsFormMessage.SucceededSaveSettings({ title: project.web?.title ?? '', favicon: project.web?.favicon ?? '' })
        }).pipe(Effect.catchTag('SaveFailed', ({ message, favicon }) => Effect.succeed(ProjectSettingsFormMessage.FailedSaveSettings({ message, favicon }))))
    }),
  )
}

const assetUrl = (projectId: string, logicalPath: string) =>
  logicalPath.startsWith('/assets/') ? `/api/projects/${encodeURIComponent(projectId)}${logicalPath}` : null

const MESSAGE_CLASS = { error: 'text-[#ffb4a8]', success: 'text-[#bfe6b5]', idle: 'text-gray-600', submitting: 'text-gray-600' } as const

const INPUT = 'min-h-8 rounded-sm border border-[#333] bg-[#202020] px-2.5 py-1'

export const ProjectSettingsFormNoDeps = Html.component({
  name: 'ProjectSettingsForm',
  props: Schema.Struct({ initialFavicon: Schema.String, initialTitle: Schema.String, projectId: Schema.String }),
  model: Schema.Struct({
    title: Schema.String,
    favicon: Schema.String,
    /** The chosen favicon file. A File is not plain data; the form holds it until submit, as the old form's state did. */
    file: Schema.NullOr(Schema.instanceOf(File)),
    status: Status,
    message: Schema.String,
  }),
  message: ProjectSettingsFormMessage,
}).make({
  init: ($) => ({ title: $.props.initialTitle, favicon: $.props.initialFavicon, file: null, status: 'idle' as const, message: '' }),
  update: {
    UpdatedTitle: ($, { value }) => $.evolve({ title: value }),
    UpdatedFavicon: ($, { value }) => $.evolve({ favicon: value }),
    ChoseFavicon: ($, { files }) => $.evolve({ file: files[0] ?? null }),
    SubmittedForm: ($) =>
      $.evolve({ status: 'submitting', message: '' }).run(
        SaveProjectSettings.make({ projectId: $.props.projectId, title: $.model.title, favicon: $.model.favicon, file: $.model.file }),
      ),
    SucceededSaveSettings: ($, { title, favicon }) =>
      $.evolve({ title, favicon, file: null, status: 'success', message: 'Saved website settings.' }),
    FailedSaveSettings: ($, { message, favicon }) =>
      favicon === null ? $.evolve({ status: 'error', message }) : $.evolve({ favicon, status: 'error', message }),
  },
  view: (h, model) => {
    const previewSrc = assetUrl(h.props.projectId, model.favicon)
    return h.form
      .class('grid gap-5 border-y border-[#242424] py-5')
      .on('submit', ProjectSettingsFormMessage.SubmittedForm())
      .children(
        h.label.class('grid gap-1.5 text-xs font-medium text-gray-400').children(
          'Browser title',
          h.input
            .class(`${INPUT} text-sm text-gray-100 outline-none transition focus:border-[#5d9bd7]`)
            .on('input', ({ value }) => ProjectSettingsFormMessage.UpdatedTitle({ value }))
            .attr('placeholder', 'Main Menu')
            .attr('type', 'text')
            .value(model.title),
        ),
        h.div.class('grid gap-3 md:grid-cols-[72px_minmax(0,1fr)]').children(
          h.div.class('grid h-[72px] w-[72px] place-items-center rounded-sm border border-[#454a50] bg-[#25282c]').children(
            previewSrc
              ? h.img.attr('alt', '').class('max-h-10 max-w-10 object-contain').attr('src', previewSrc)
              : h.span.class('font-mono text-[10px] uppercase text-gray-600').children('Icon'),
          ),
          h.div.class('grid gap-3').children(
            h.label.class('grid gap-1.5 text-xs font-medium text-gray-400').children(
              'Favicon asset path',
              h.input
                .class(`${INPUT} font-mono text-xs text-gray-100 outline-none transition focus:border-[#5d9bd7]`)
                .on('input', ({ value }) => ProjectSettingsFormMessage.UpdatedFavicon({ value }))
                .attr('placeholder', '/assets/image/favicon.png')
                .attr('type', 'text')
                .value(model.favicon),
            ),
            h.label.class('grid gap-1.5 text-xs font-medium text-gray-400').children(
              'Upload favicon',
              h.input
                .attr('accept', 'image/png,image/jpeg,image/webp,image/gif,image/x-icon,image/vnd.microsoft.icon,image/svg+xml')
                .class(
                  `${INPUT} text-sm text-gray-100 file:mr-3 file:rounded-sm file:border-0 file:bg-[#3b3f44] file:px-2 file:py-1 file:text-xs file:font-semibold file:text-gray-100`,
                )
                .on('change', ({ files }) => ProjectSettingsFormMessage.ChoseFavicon({ files }))
                .attr('type', 'file'),
            ),
          ),
        ),
        h.div.class('flex flex-wrap items-center justify-between gap-3 border-t border-[#242424] pt-4').children(
          h.p.attr('aria-live', 'polite').class(`m-0 min-h-4 text-xs ${MESSAGE_CLASS[model.status]}`).children(model.message),
          h.button
            .class(
              'min-h-8 min-w-[88px] rounded-sm border border-[#2a6da3] bg-[#173247] px-3 py-1 text-xs font-semibold text-[#cfe6ff] transition hover:bg-[#1d3d54] active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50',
            )
            .disabled(model.status === 'submitting')
            .attr('type', 'submit')
            .children(model.status === 'submitting' ? 'Saving' : 'Save'),
        ),
      )
  },
})

export const ProjectSettingsForm = ProjectSettingsFormNoDeps.pipe(
  Component.provide(SaveProjectSettings.layer.pipe(Layer.provide(SceneApi.layer))),
)
