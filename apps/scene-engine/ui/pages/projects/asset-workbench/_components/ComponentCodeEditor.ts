/**
 * The asset source editor: its HTML/SVG and CSS, a live preview, the reference
 * image and the loop render. Save writes the source; Publish Asset promotes
 * the item into the project's assets.
 */
import { Command, Component, UiSchema } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Effect, Layer, Schema } from 'effect'
import { AssetCreationRecord } from '@/features/asset-creation/types'
import { AssetCreationsTag, AssetsTag } from '../../../../queries/tags'
import { SceneApi } from '../../../../shared/api'
import { failureOr } from '../../_components/failure'

export const ComponentCodeEditorMessage = UiSchema.TaggedEnum({
  UpdatedHtml: { value: Schema.String },
  UpdatedCss: { value: Schema.String },
  ClickedSave: {},
  ClickedPublish: {},
  SucceededSaveAsset: { record: AssetCreationRecord },
  SucceededPublishAsset: { id: Schema.String, record: AssetCreationRecord },
  FailedAssetAction: { message: Schema.String },
})

const assetApi = (projectId: string, assetId: string, rest = '') => `/api/projects/${projectId}/helpers/asset-creation/assets/${assetId}${rest}`

/** PUT the item's HTML and CSS. */
export class SaveAssetSource extends Command.Service<SaveAssetSource>()('scene-engine/SaveAssetSource', {
  args: { projectId: Schema.String, assetId: Schema.String, componentHtml: Schema.String, componentCss: Schema.String },
  success: ComponentCodeEditorMessage,
  invalidates: () => [AssetCreationsTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* SceneApi
      return ({ projectId, assetId, componentHtml, componentCss }) =>
        api.send(AssetCreationRecord, 'PUT', assetApi(projectId, assetId), { componentHtml, componentCss }).pipe(
          Effect.match({
            onSuccess: (record) => ComponentCodeEditorMessage.SucceededSaveAsset({ record }),
            onFailure: (error) => ComponentCodeEditorMessage.FailedAssetAction({ message: failureOr(error, 'Save failed.') }),
          }),
        )
    }),
  )
}

const Promoted = Schema.Struct({ id: Schema.String, record: AssetCreationRecord })

/** POST promote: the item becomes a project asset. */
export class PublishAsset extends Command.Service<PublishAsset>()('scene-engine/PublishAsset', {
  args: { projectId: Schema.String, assetId: Schema.String },
  success: ComponentCodeEditorMessage,
  invalidates: () => [AssetCreationsTag, AssetsTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* SceneApi
      return ({ projectId, assetId }) =>
        api.send(Promoted, 'POST', assetApi(projectId, assetId, '/promote')).pipe(
          Effect.match({
            onSuccess: ({ id, record }) => ComponentCodeEditorMessage.SucceededPublishAsset({ id, record }),
            onFailure: (error) => ComponentCodeEditorMessage.FailedAssetAction({ message: failureOr(error, 'Promotion failed.') }),
          }),
        )
    }),
  )
}

/** The preview document: the source with its image path filled in, on a transparent page. */
const previewDocument = (componentHtml: string, componentCss: string, sourceUrl: string) => {
  const html = componentHtml.split('__SOURCE_IMAGE__').join(sourceUrl)
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <style>
    html, body {
      margin: 0;
      min-height: 100%;
      background: transparent;
    }

    body {
      display: grid;
      place-items: center;
      padding: 24px;
      color: #e5e7eb;
      font-family: ui-sans-serif, system-ui, sans-serif;
    }

    ${componentCss}
  </style>
</head>
<body>
${html}
</body>
</html>`
}

const TEXTAREA =
  'min-h-0 resize-none rounded-sm border border-[#333] bg-[#161616] p-3 font-mono text-xs leading-5 text-gray-200 outline-none focus:border-[#5d7790]'
const HEADING = 'm-0 text-sm font-semibold uppercase tracking-wide text-gray-400'

export const ComponentCodeEditorNoDeps = Html.component({
  name: 'ComponentCodeEditor',
  props: Schema.Struct({ initialRecord: AssetCreationRecord, sourceUrl: Schema.String, renderUrl: Schema.NullOr(Schema.String) }),
  model: Schema.Struct({
    record: AssetCreationRecord,
    componentHtml: Schema.String,
    componentCss: Schema.String,
    pending: Schema.Boolean,
    message: Schema.String,
    error: Schema.NullOr(Schema.String),
  }),
  message: ComponentCodeEditorMessage,
}).make({
  init: ($) => ({
    record: $.props.initialRecord,
    componentHtml: $.props.initialRecord.componentHtml,
    componentCss: $.props.initialRecord.componentCss,
    pending: false,
    message: '',
    error: null,
  }),
  update: {
    UpdatedHtml: ($, { value }) => $.evolve({ componentHtml: value }),
    UpdatedCss: ($, { value }) => $.evolve({ componentCss: value }),
    ClickedSave: ($) =>
      $.evolve({ pending: true, error: null, message: '' }).run(
        SaveAssetSource.make({
          projectId: $.model.record.projectId,
          assetId: $.model.record.id,
          componentHtml: $.model.componentHtml,
          componentCss: $.model.componentCss,
        }),
      ),
    ClickedPublish: ($) =>
      $.evolve({ pending: true, error: null, message: '' }).run(PublishAsset.make({ projectId: $.model.record.projectId, assetId: $.model.record.id })),
    SucceededSaveAsset: ($, { record }) => $.evolve({ record, pending: false, message: 'Saved.' }),
    SucceededPublishAsset: ($, { id, record }) => $.evolve({ record, pending: false, message: `Promoted as ${id}.` }),
    FailedAssetAction: ($, { message }) => $.evolve({ pending: false, error: message }),
  },
  view: (h, model) => {
    const { record, pending } = model
    const { sourceUrl, renderUrl } = h.props
    return h.div.class('grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(320px,0.78fr)]').children(
      h.section.class('grid min-h-[calc(100dvh-190px)] grid-rows-[auto_minmax(0,1fr)_minmax(0,1fr)] gap-3').children(
        h.div.class('flex flex-wrap items-center justify-between gap-2').children(
          h.div.children(h.h2.class(HEADING).children('Asset Source'), h.p.class('mt-1 font-mono text-xs text-gray-600').children(record.id)),
          h.div.class('flex flex-wrap items-center gap-2').children(
            h.button
              .attr('type', 'button')
              .on('click', ComponentCodeEditorMessage.ClickedSave())
              .disabled(pending)
              .class(
                'rounded-sm border border-[#2a6da3] bg-[#173247] px-3 py-1.5 text-xs text-[#cfe6ff] hover:bg-[#1d3d54] active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50',
              )
              .children('Save'),
            h.button
              .attr('type', 'button')
              .on('click', ComponentCodeEditorMessage.ClickedPublish())
              .disabled(pending)
              .class(
                'rounded-sm border border-[#444] bg-[#202020] px-3 py-1.5 text-xs text-gray-200 hover:bg-[#2a2a2a] active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50',
              )
              .children('Publish Asset'),
          ),
        ),
        h.label.class('grid min-h-0 gap-1.5 text-xs text-gray-500').children(
          'HTML / SVG',
          h.textarea
            .value(model.componentHtml)
            .on('input', ({ value }) => ComponentCodeEditorMessage.UpdatedHtml({ value }))
            .attr('spellcheck', 'false')
            .class(TEXTAREA),
        ),
        h.label.class('grid min-h-0 gap-1.5 text-xs text-gray-500').children(
          'CSS',
          h.textarea
            .value(model.componentCss)
            .on('input', ({ value }) => ComponentCodeEditorMessage.UpdatedCss({ value }))
            .attr('spellcheck', 'false')
            .class(TEXTAREA),
        ),
      ),
      h.aside.class('grid content-start gap-4').children(
        h.section.class('border-y border-[#242424] py-4').children(
          h.h2.class(HEADING).children('Reference'),
          h.div
            .class('mt-3 grid min-h-48 place-items-center bg-[#101010] p-3')
            .children(h.img.attr('src', sourceUrl).attr('alt', '').class('max-h-72 max-w-full object-contain')),
        ),
        h.section.class('border-y border-[#242424] py-4').children(
          h.div.class('flex items-center justify-between gap-2').children(
            h.h2.class(HEADING).children('Preview'),
            record.promotedAssetId ? h.span.class('font-mono text-[11px] text-emerald-400').children(record.promotedAssetId) : null,
          ),
          h.iframe
            .attr('title', `${record.name} preview`)
            .attr('srcdoc', previewDocument(model.componentHtml, model.componentCss, sourceUrl))
            .class('mt-3 h-72 w-full rounded-sm border border-[#333] bg-[#101010]'),
        ),
        renderUrl
          ? h.section.class('border-y border-[#242424] py-4').children(
              h.h2.class(HEADING).children('Loop Render'),
              h.div
                .class('mt-3 grid min-h-40 place-items-center bg-[#101010] p-3')
                .children(h.img.attr('src', renderUrl).attr('alt', '').class('max-h-56 max-w-full object-contain')),
            )
          : null,
        h.div
          .class('min-h-4 text-xs')
          .children(model.error ? h.span.class('text-red-400').children(model.error) : h.span.class('text-emerald-400').children(model.message)),
      ),
    )
  },
})

export const ComponentCodeEditor = ComponentCodeEditorNoDeps.pipe(
  Component.provide(Layer.mergeAll(SaveAssetSource.layer, PublishAsset.layer).pipe(Layer.provide(SceneApi.layer))),
)
