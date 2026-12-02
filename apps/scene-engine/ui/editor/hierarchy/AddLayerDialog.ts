/**
 * The Add layer dialog (the old AddLayerDialog): a group or a text layer at
 * once, or a layer type, then one of the registry's assets of that type. It
 * builds the layer from EditorProvider's scene and registry and hands it to
 * the hierarchy, which says where it goes.
 */
import { UiSchema } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Schema } from 'effect'
import {
  ADDABLE_OBJECT_TYPES,
  AddableObjectType,
  createGroupObject,
  createObjectFromAsset,
  createTextObject,
  getAssetsForAddableType,
} from '@/lib/create-scene-object'
import { EditorProviderNoDeps } from '../EditorProvider'
import { LayerDoc } from '../domain/scene-ops'

export const AddLayerDialogProps = Schema.Struct({ parentPath: Schema.String })
export const AddLayerDialogModel = Schema.Struct({ selectedType: Schema.NullOr(AddableObjectType) })

export const AddLayerDialogMessage = UiSchema.TaggedEnum({
  ClickedType: { type: AddableObjectType },
  ClickedAsset: { assetId: Schema.String },
  ClickedClose: {},
  PressedBackdrop: {},
  PressedPanel: {},
})

export const AddLayerDialogEvents = UiSchema.TaggedEnum({
  Picked: { layer: LayerDoc },
  RequestedClose: {},
})

export const AddLayerDialog = Html.component({
  name: 'AddLayerDialog',
  props: AddLayerDialogProps,
  model: AddLayerDialogModel,
  message: AddLayerDialogMessage,
  events: AddLayerDialogEvents,
  reads: { provider: EditorProviderNoDeps },
}).make({
  init: () => ({ selectedType: null }),
  update: {
    ClickedType: ($, { type }) => {
      const scene = $.reads.provider.scene
      if (type === 'group') return scene ? $.emit(AddLayerDialogEvents.Picked({ layer: createGroupObject(scene) })) : $.model
      if (type === 'text') return scene ? $.emit(AddLayerDialogEvents.Picked({ layer: createTextObject(scene) })) : $.model
      return $.evolve({ selectedType: type })
    },
    ClickedAsset: ($, { assetId }) => {
      const { scene, registry } = $.reads.provider
      const entry = registry?.[assetId]
      return scene && entry ? $.emit(AddLayerDialogEvents.Picked({ layer: createObjectFromAsset(assetId, entry, scene) })) : $.model
    },
    ClickedClose: ($) => $.emit(AddLayerDialogEvents.RequestedClose()),
    PressedBackdrop: ($) => $.emit(AddLayerDialogEvents.RequestedClose()),
    // A press inside the panel is not a press on the backdrop.
    PressedPanel: ($) => $.model,
  },
  view: (h, model) => {
    const { registry } = h.reads.provider
    const { selectedType } = model
    const assets = registry && selectedType ? getAssetsForAddableType(registry, selectedType) : []
    return h.div
      .class('fixed inset-0 z-20 grid place-items-center bg-black/55')
      .on('mousedown', AddLayerDialogMessage.PressedBackdrop())
      .children(
        h.div
          .class('w-[420px] max-w-[calc(100vw-32px)] bg-[#171717] border border-[#333] shadow-[0_18px_40px_rgba(0,0,0,0.45)]')
          .on('mousedown', AddLayerDialogMessage.PressedPanel())
          .children(
            h.div.class('flex items-center justify-between border-b border-[#2b2b2b] px-3 py-2').children(
              h.div.children(
                h.h3.class('m-0 text-xs font-semibold text-gray-200').children('Add layer'),
                h.p.class('m-0 mt-0.5 text-[10px] font-mono text-gray-600').children(h.props.parentPath === '' ? 'Top level' : 'Group children'),
              ),
              h.button
                .attr('type', 'button')
                .on('click', AddLayerDialogMessage.ClickedClose())
                .class('h-6 w-6 border border-[#333] bg-[#202020] text-gray-400 hover:text-gray-200 active:translate-y-px')
                .attr('aria-label', 'Close add layer dialog')
                .children('x'),
            ),
            h.div.class('grid grid-cols-[150px_1fr] min-h-[260px]').children(
              h.div.class('border-r border-[#2b2b2b] p-2').children(
                ADDABLE_OBJECT_TYPES.map(({ type, label }) =>
                  h.button
                    .key(type)
                    .attr('type', 'button')
                    .on('click', AddLayerDialogMessage.ClickedType({ type }))
                    .class(
                      `mb-1 block w-full border px-2 py-1.5 text-left text-xs active:translate-y-px ${
                        selectedType === type
                          ? 'border-[#3d6f91] bg-[#1d3247] text-gray-100'
                          : 'border-transparent bg-transparent text-gray-400 hover:bg-[#222] hover:text-gray-200'
                      }`,
                    )
                    .children(label),
                ),
              ),
              h.div.class('p-2').children(
                !selectedType
                  ? h.p.class('m-0 p-2 text-xs text-gray-600').children('Choose a layer type.')
                  : !registry
                    ? h.p.class('m-0 p-2 text-xs italic text-gray-600').children('Loading registry...')
                    : assets.length === 0
                      ? h.p.class('m-0 p-2 text-xs text-gray-600').children('No assets available for this type.')
                      : h.ul.class('m-0 max-h-[300px] list-none overflow-auto p-0 text-[11px] font-mono').children(
                          assets.map(({ id, path }) =>
                            h.li.key(id).children(
                              h.button
                                .attr('type', 'button')
                                .on('click', AddLayerDialogMessage.ClickedAsset({ assetId: id }))
                                .class('flex w-full min-w-0 gap-2 px-2 py-1 text-left hover:bg-[#222] active:translate-y-px')
                                .children(
                                  h.span.class('shrink-0 text-gray-300').children(id),
                                  h.span.class('overflow-hidden text-ellipsis whitespace-nowrap text-gray-600').children(path),
                                ),
                            ),
                          ),
                        ),
              ),
            ),
          ),
      )
  },
})
