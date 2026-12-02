/**
 * The inspector's asset select (the old AssetSwapDropdown): the project's
 * assets of the layer's type. The current asset stays an option even when the
 * library does not list it.
 */
import { UiSchema } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Schema } from 'effect'
import { AsyncResult } from 'effect/reactivity'
import { AssetType } from '@/types/scene'
import { GetAssetLibrary } from '../queries/GetAssetLibrary'

export const AssetSwapDropdownProps = Schema.Struct({ assetId: Schema.String, assetType: AssetType, projectId: Schema.NullOr(Schema.String) })

export const AssetSwapDropdownMessage = UiSchema.TaggedEnum({ PickedOption: { assetId: Schema.String } })

export const AssetSwapDropdownEvents = UiSchema.TaggedEnum({ Picked: { assetId: Schema.String } })

export const AssetSwapDropdown = Html.component({
  name: 'AssetSwapDropdown',
  props: AssetSwapDropdownProps,
  model: Schema.Null,
  message: AssetSwapDropdownMessage,
  events: AssetSwapDropdownEvents,
  queries: { assets: { query: GetAssetLibrary, args: ({ props }) => ({ type: props.assetType, projectId: props.projectId }) } },
}).make({
  init: () => null,
  update: {
    PickedOption: ($, { assetId }) => (assetId === $.props.assetId ? $.model : $.emit(AssetSwapDropdownEvents.Picked({ assetId }))),
  },
  view: (h) => {
    const { assetId } = h.props
    const result = h.queries.assets
    const assets = AsyncResult.isSuccess(result) ? result.value : AsyncResult.isFailure(result) ? [] : null
    const error = AsyncResult.isFailure(result) ? `Asset library failed` : null
    const current = assets?.find((asset) => asset.id === assetId) ?? null
    return h.div.class('min-w-0').children(
      h.select
        .value(assetId)
        .on('change', ({ value }) => AssetSwapDropdownMessage.PickedOption({ assetId: value }))
        .disabled(assets === null)
        .class('w-full rounded-sm border border-[#2a2a2a] bg-[#0e0e0e] px-1 py-0.5 font-mono text-xs text-gray-300')
        .children(
          assets === null
            ? h.option.key('loading').attr('value', assetId).children('Loading...')
            : [
                !assets.some((asset) => asset.id === assetId) && h.option.key(`current:${assetId}`).attr('value', assetId).children(assetId),
                ...assets.map((asset) => h.option.key(asset.id).attr('value', asset.id).children(asset.label)),
              ],
        ),
      h.div.class('mt-1 truncate font-mono text-[10px] text-gray-600').children(current?.file ?? assetId),
      error && h.span.class('mt-1 block text-[10px] text-red-400').children(error),
    )
  },
})
