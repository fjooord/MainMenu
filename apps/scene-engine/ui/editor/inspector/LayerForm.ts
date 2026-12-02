/**
 * The selected layer's inspector (the old LayerForm and InspectorHeader):
 * name, visibility and delete, the asset, transform, appearance, the schema
 * properties, text, effect properties, slots and events. The layer is
 * EditorProvider's: each field change is an edit sent to it. The form keeps
 * only the name being typed, which sections are open, which description
 * shows, and the asset's measured aspect ratio.
 */
import { Component, Mount, UiSchema } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Effect, Layer, Option, Schema, Stream } from 'effect'
import { buildGeneralSection, extractSchemaPropertyKeys, getBuiltinPropertySchema } from '@/lib/builtin-property-schemas'
import { NUMERIC_PROPERTY_STEPS } from '@/lib/inspector-config'
import { resolveRuntimeUrl } from '@/renderer/runtime-url'
import { type Appearance, AssetType, type EventBinding, type Registry, type SceneJson, type SceneObjectType, type Slot, type Transform } from '@/types/scene'
import { AnchorSelect, BlendSelect, FieldRow, FitSelect, InspectorSection, RangedInput, ReadonlyValue } from '../components/inputs/fields'
import { EditorProviderMessage, EditorProviderNoDeps } from '../EditorProvider'
import { patchFromDottedKey, resolveLayer } from '../domain/scene-ops'
import { GetAssetLibrary } from '../queries/GetAssetLibrary'
import { SceneApi } from '../../shared/api'
import { AssetSwapDropdown } from './AssetSwapDropdown'
import { MainMenuConfigEditor } from './MainMenuConfigEditor'
import { PropertySection, type PropertyViewState } from './PropertyFields'
import { EventsSection, ManifestPropertyField, PositionAxisInput, SlotsSection, TextSection } from './sections'

const MEDIA_TYPES = new Set(['video', 'image'])
const TEXT_PROPERTY_KEYS = new Set(['text', 'fontFamily', 'fontSize', 'fontWeight', 'color', 'lineHeight', 'letterSpacing', 'textAlign', 'customCss'])
const MEDIA_PROPERTY_DEFAULTS = { repeat_x: 1, repeat_y: 1, position_x: 0, position_y: 0, scale: 1, rotation: 0, speed: 1 }
const MAIN_MENU_SYSTEM_SECTIONS = new Set([
  'main-menu-system-data',
  'main-menu-system-menu-layout',
  'main-menu-system-shield-layout',
  'main-menu-system-side-layout',
  'main-menu-system-detail-layout',
  'main-menu-system-back-layout',
  'main-menu-system-motion',
  'main-menu-system-input',
  'main-menu-system-audio',
])

const steps = (key: string) => NUMERIC_PROPERTY_STEPS[key] ?? { min: 0, max: 1, step: 0.01 }

// ---------------------------------------------------------------------------
// The asset's aspect ratio, for a width or height left on auto
// ---------------------------------------------------------------------------

const AspectSource = Schema.Struct({
  type: Schema.NullOr(Schema.String),
  src: Schema.NullOr(Schema.String),
  manifestRatio: Schema.NullOr(Schema.Number),
  layerId: Schema.NullOr(Schema.String),
})
type AspectSource = typeof AspectSource.Type

/** The asset's size could not be read. */
class AspectRatioUnavailable extends Schema.TaggedError<AspectRatioUnavailable>()('AspectRatioUnavailable', {}) {}

const ratioCache = new Map<string, Promise<number | null>>()

/** Resolves the aspect ratio of the layer's asset, again whenever the asset changes. */
export const ResolveAspectRatio = Mount.makeStream('ResolveAspectRatio', { args: { source: AspectSource } }, (_node: HTMLElement, _args, changes) => {
    const measuredRatio = (layerId: string | null): number | null => {
      if (!layerId) return null
      const element = document.querySelector<HTMLElement>(`[data-layer-id="${CSS.escape(layerId)}"]`)
      const rect = element?.getBoundingClientRect()
      return rect && rect.width > 0 && rect.height > 0 ? rect.width / rect.height : null
    }

    const svgRatio = (text: string): number | null => {
      const svg = new DOMParser().parseFromString(text, 'image/svg+xml').documentElement
      const [, , width = 0, height = 0] = (svg.getAttribute('viewBox') ?? '').trim().split(/[\s,]+/).map(Number)
      if (width > 0 && height > 0) return width / height
      const w = Number.parseFloat(svg.getAttribute('width') ?? '')
      const h = Number.parseFloat(svg.getAttribute('height') ?? '')
      return w > 0 && h > 0 ? w / h : null
    }

    const mediaRatio = (type: string, src: string): Promise<number | null> =>
      new Promise((resolve) => {
        if (type === 'image') {
          const image = new Image()
          image.onload = () => resolve(image.naturalWidth > 0 && image.naturalHeight > 0 ? image.naturalWidth / image.naturalHeight : null)
          image.onerror = () => resolve(null)
          image.src = src
          return
        }
        const video = document.createElement('video')
        video.preload = 'metadata'
        video.onloadedmetadata = () => resolve(video.videoWidth > 0 && video.videoHeight > 0 ? video.videoWidth / video.videoHeight : null)
        video.onerror = () => resolve(null)
        video.src = src
      })

    const resolveRatio = (source: AspectSource): Promise<number | null> => {
      if (source.type === null) return Promise.resolve(measuredRatio(source.layerId))
      if (source.manifestRatio !== null && source.manifestRatio > 0) return Promise.resolve(source.manifestRatio)
      const key = `${source.type}:${source.src ?? source.layerId ?? ''}`
      const cached = ratioCache.get(key)
      if (cached) return cached
      const { type, src, layerId } = source
      const promise = (async () => {
        if (src !== null) {
          const url = resolveRuntimeUrl(src)
          if (src.endsWith('.svg')) {
            try {
              const response = await fetch(url)
              if (response.ok) return svgRatio(await response.text())
            } catch {
              return measuredRatio(layerId)
            }
          }
          if (type === 'image' || type === 'video') return mediaRatio(type, url)
        }
        return measuredRatio(layerId)
      })()
      ratioCache.set(key, promise)
      return promise
    }
  return changes.pipe(
    Stream.switchMap(({ source }) =>
      Stream.fromEffect(Effect.tryPromise({ try: () => resolveRatio(source), catch: () => new AspectRatioUnavailable() }).pipe(Effect.orElseSucceed(() => null))),
    ),
    Stream.map((ratio: number | null) => (ratio !== null && Number.isFinite(ratio) && ratio > 0 ? ratio : null)),
  )
})

// ---------------------------------------------------------------------------
// The component
// ---------------------------------------------------------------------------

export const LayerFormProps = Schema.Struct({ path: Schema.String })

export const LayerFormModel = Schema.Struct({
  draftName: Schema.NullOr(Schema.String),
  sectionOpen: Schema.Record(Schema.String, Schema.Boolean),
  openDescription: Schema.NullOr(Schema.String),
  aspectRatio: Schema.NullOr(Schema.Number),
})

export const LayerFormMessage = UiSchema.TaggedEnum({
  ToggledVisible: { visible: Schema.Boolean },
  UpdatedName: { name: Schema.String },
  PressedKeyInName: { key: Schema.String },
  BlurredName: {},
  ClickedDelete: {},
  PickedAsset: { assetId: Schema.String },
  PickedSlotAsset: { index: Schema.Number, assetId: Schema.String },
  EditedField: { key: Schema.String, value: Schema.Unknown },
  EditedSchemaProperty: { key: Schema.String, value: Schema.Unknown },
  ToggledFill: { fill: Schema.Boolean },
  ChangedWidth: { width: Schema.Number },
  ChangedHeight: { height: Schema.Number },
  ToggledWidthAuto: { auto: Schema.Boolean },
  ToggledHeightAuto: { auto: Schema.Boolean },
  EditedSlotAppearance: { index: Schema.Number, key: Schema.String, value: Schema.Unknown },
  EditedSlotProperty: { index: Schema.Number, key: Schema.String, value: Schema.Unknown },
  ToggledSection: { id: Schema.String, byDefault: Schema.Boolean },
  ToggledDescription: { id: Schema.String },
  DismissedDescription: {},
  CompletedResolveAspectRatio: { ratio: Schema.NullOr(Schema.Number) },
})
type LayerFormMessage = typeof LayerFormMessage.Type

type Json = Record<string, unknown>
type Explicit = { x?: number | string; y?: number | string; width?: number | 'auto'; height?: number | 'auto'; anchor?: string }

const transformOf = (layer: Json) => layer.transform as Transform | undefined
const explicitOf = (layer: Json): Explicit | undefined => {
  const transform = transformOf(layer)
  return transform?.mode === 'fill' ? undefined : (transform as Explicit | undefined)
}

const LayerFormDef = Html.component({
  name: 'LayerForm',
  props: LayerFormProps,
  model: LayerFormModel,
  message: LayerFormMessage,
  reads: { provider: EditorProviderNoDeps },
})

/** The layer at `path`, and the stage size. */
const context = (scene: SceneJson | null, path: string) => ({
  layer: scene ? resolveLayer(scene, path) : null,
  stageWidth: scene?.stage?.width ?? 1440,
  stageHeight: scene?.stage?.height ?? 1080,
})

const edited = (path: string, patch: Json) => EditorProviderMessage.EditedLayer({ path, patch })
const committed = (path: string, dottedKey: string, value: unknown) => edited(path, patchFromDottedKey(dottedKey, value))

const heightForWidth = (width: number, ratio: number | null, stageWidth: number, stageHeight: number) =>
  !ratio || stageHeight <= 0 ? null : Number(((width * (stageWidth / stageHeight)) / ratio).toFixed(2))

const widthForHeight = (height: number, ratio: number | null, stageWidth: number, stageHeight: number) =>
  !ratio || stageWidth <= 0 ? null : Number((height * ratio * (stageHeight / stageWidth)).toFixed(2))

/** The edit for a new width: with the height on auto and a known ratio, the height follows. */
const widthEdit = (scene: SceneJson | null, path: string, width: number, ratio: number | null) => {
  const { layer, stageWidth, stageHeight } = context(scene, path)
  const height = layer && explicitOf(layer)?.height === 'auto' ? heightForWidth(width, ratio, stageWidth, stageHeight) : null
  return height !== null ? edited(path, { transform: { width, height } }) : committed(path, 'transform.width', width)
}

/** The edit for a new height: with the width on auto and a known ratio, the width follows. */
const heightEdit = (scene: SceneJson | null, path: string, height: number, ratio: number | null) => {
  const { layer, stageWidth, stageHeight } = context(scene, path)
  const width = layer && explicitOf(layer)?.width === 'auto' ? widthForHeight(height, ratio, stageWidth, stageHeight) : null
  return width !== null ? edited(path, { transform: { width, height } }) : committed(path, 'transform.height', height)
}

/** Writes the typed name when it differs from the layer's. An empty name clears it. */
const commitName = LayerFormDef.update(($) => {
  const draft = $.model.draftName
  if (draft === null) return $.model
  const { layer } = context($.reads.provider.scene, $.props.path)
  const name = layer ? (typeof layer.name === 'string' ? layer.name : String(layer.id)) : ''
  const next = draft.trim()
  const cleared = $.evolve({ draftName: null })
  return next === name ? cleared : cleared.send(EditorProviderNoDeps, EditorProviderMessage.EditedLayer({ path: $.props.path, patch: { name: next || undefined } }))
})

/** The edit that sets `key` in one slot's appearance or media properties. */
const slotEdit = (scene: SceneJson | null, path: string, index: number, field: 'appearance' | 'properties', key: string, value: unknown) => {
  const { layer } = context(scene, path)
  const slots: ReadonlyArray<Slot> = Array.isArray(layer?.slots) ? (layer.slots as ReadonlyArray<Slot>) : []
  return edited(path, { slots: slots.map((slot, i) => (i === index ? { ...slot, [field]: { ...(slot[field] ?? {}), [key]: value } } : slot)) })
}

const DELETE_ICON_PATH =
  'M2 4h12M5.333 4V2.667a1.333 1.333 0 011.334-1.334h2.666a1.333 1.333 0 011.334 1.334V4M6.667 7.333v4M9.333 7.333v4M12.667 4v9.333a1.333 1.333 0 01-1.334 1.334H4.667a1.333 1.333 0 01-1.334-1.334V4'

const assetSource = (registry: Registry | null, assetId: string | undefined, layerId: string | null): AspectSource => {
  const entry = assetId && registry ? registry[assetId] : undefined
  if (!entry) return { type: null, src: null, manifestRatio: null, layerId }
  const manifestRatio = 'manifest' in entry ? entry.manifest?.aspectRatio : undefined
  return {
    type: entry.type,
    src: 'file' in entry ? entry.file : entry.path,
    manifestRatio: typeof manifestRatio === 'number' ? manifestRatio : null,
    layerId,
  }
}

const decodeAssetType = Schema.decodeUnknownOption(AssetType)

export const LayerFormNoDeps = LayerFormDef.make({
  init: () => ({ draftName: null, sectionOpen: {}, openDescription: null, aspectRatio: null }),
  update: {
    ToggledVisible: ($, { visible }) => $.send(EditorProviderNoDeps, committed($.props.path, 'visible', visible)),
    UpdatedName: ($, { name }) => $.evolve({ draftName: name }),
    PressedKeyInName: ($, { key }) =>
      key === 'Enter' ? commitName($, LayerFormMessage.BlurredName()) : key === 'Escape' ? $.evolve({ draftName: null }) : $.model,
    BlurredName: commitName,
    ClickedDelete: ($) => $.send(EditorProviderNoDeps, EditorProviderMessage.DeletedLayer({ path: $.props.path })),
    PickedAsset: ($, { assetId }) => $.send(EditorProviderNoDeps, EditorProviderMessage.SwappedLayerAsset({ path: $.props.path, assetId })),
    PickedSlotAsset: ($, { index, assetId }) =>
      $.send(EditorProviderNoDeps, EditorProviderMessage.SwappedSlotAsset({ path: $.props.path, slotIndex: index, assetId })),
    EditedField: ($, { key, value }) => $.send(EditorProviderNoDeps, committed($.props.path, key, value)),
    EditedSchemaProperty: ($, { key, value }) =>
      $.send(
        EditorProviderNoDeps,
        committed($.props.path, `properties.${key}`, (key === 'repeat_x' || key === 'repeat_y') && typeof value === 'number' ? Math.round(value) : value),
      ),
    ToggledFill: ($, { fill }) => {
      const path = $.props.path
      if (fill)
        return $.send(EditorProviderNoDeps, edited(path, { transform: { mode: 'fill', x: undefined, y: undefined, width: undefined, height: undefined, anchor: undefined } }))
      const transform = context($.reads.provider.scene, path).layer?.transform
      const previous = typeof transform === 'object' && transform !== null ? (transform as { rotation?: number; scale?: number }) : {}
      return $.send(
        EditorProviderNoDeps,
        edited(path, {
          transform: { mode: undefined, x: 0, y: 0, width: 'auto', height: 'auto', rotation: previous.rotation ?? 0, scale: previous.scale ?? 1, anchor: 'top-left' },
        }),
      )
    },
    ChangedWidth: ($, { width }) => $.send(EditorProviderNoDeps, widthEdit($.reads.provider.scene, $.props.path, width, $.model.aspectRatio)),
    ChangedHeight: ($, { height }) => $.send(EditorProviderNoDeps, heightEdit($.reads.provider.scene, $.props.path, height, $.model.aspectRatio)),
    ToggledWidthAuto: ($, { auto }) => {
      const { scene } = $.reads.provider
      const path = $.props.path
      if (auto) return $.send(EditorProviderNoDeps, committed(path, 'transform.width', 'auto'))
      const { layer, stageWidth, stageHeight } = context(scene, path)
      const height = layer ? explicitOf(layer)?.height : undefined
      const width = typeof height === 'number' ? (widthForHeight(height, $.model.aspectRatio, stageWidth, stageHeight) ?? 50) : 50
      return $.send(EditorProviderNoDeps, widthEdit(scene, path, width, $.model.aspectRatio))
    },
    ToggledHeightAuto: ($, { auto }) => {
      const { scene } = $.reads.provider
      const path = $.props.path
      if (auto) return $.send(EditorProviderNoDeps, committed(path, 'transform.height', 'auto'))
      const { layer, stageWidth, stageHeight } = context(scene, path)
      const width = layer ? explicitOf(layer)?.width : undefined
      const height = typeof width === 'number' ? (heightForWidth(width, $.model.aspectRatio, stageWidth, stageHeight) ?? 50) : 50
      return $.send(EditorProviderNoDeps, heightEdit(scene, path, height, $.model.aspectRatio))
    },
    EditedSlotAppearance: ($, { index, key, value }) => $.send(EditorProviderNoDeps, slotEdit($.reads.provider.scene, $.props.path, index, 'appearance', key, value)),
    EditedSlotProperty: ($, { index, key, value }) => $.send(EditorProviderNoDeps, slotEdit($.reads.provider.scene, $.props.path, index, 'properties', key, value)),
    ToggledSection: ($, { id, byDefault }) => $.evolve({ sectionOpen: (open) => ({ ...open, [id]: !(open[id] ?? byDefault) }) }),
    ToggledDescription: ($, { id }) => $.evolve({ openDescription: $.model.openDescription === id ? null : id }),
    DismissedDescription: ($) => $.evolve({ openDescription: null }),
    CompletedResolveAspectRatio: ($, { ratio }) => $.evolve({ aspectRatio: ratio }),
  },
  view: (h, model) => {
    const { scene, registry, projectId, componentSchemas } = h.reads.provider
    const path = h.props.path
    const layer = (scene ? resolveLayer(scene, path) : null) ?? {}
    const transform = transformOf(layer)
    const appearance = (layer.appearance ?? {}) as Appearance
    const props = (layer.properties ?? {}) as Json
    const isFill = transform?.mode === 'fill'
    const explicit = explicitOf(layer)
    const layerType = typeof layer.type === 'string' ? layer.type : undefined
    const isMedia = layerType ? MEDIA_TYPES.has(layerType) : false
    const isText = layerType === 'text'
    const isSubLayer = typeof layer.layer === 'string' && typeof layer.type !== 'string'
    const assetId = typeof layer.asset === 'string' ? layer.asset : undefined
    const isMainMenuSystem = layerType === 'component' && assetId === 'main-menu-system'
    const entry = assetId && registry ? registry[assetId] : undefined
    const assetType = entry ? Option.getOrNull(decodeAssetType(entry.type)) : null
    const manifest = (entry && 'manifest' in entry ? entry.manifest : undefined) ?? null
    const layerSchema =
      getBuiltinPropertySchema(layerType as SceneObjectType | undefined) ??
      (layerType === 'component' && assetId ? (componentSchemas[assetId] ?? null) : null)
    const declared = layerSchema ? extractSchemaPropertyKeys(layerSchema) : new Set<string>()
    const orphans = Object.entries(props).filter(
      ([key]) => !declared.has(key) && !(isText && TEXT_PROPERTY_KEYS.has(key)) && !(isMainMenuSystem && key === 'menu-config'),
    )
    const sections = layerSchema?.sections.filter((section) => !(isMainMenuSystem && MAIN_MENU_SYSTEM_SECTIONS.has(section.id))) ?? []
    const name = typeof layer.name === 'string' ? layer.name : String(layer.id)
    const layerId = typeof layer.id === 'string' ? layer.id : null
    const events = (Array.isArray(layer.events) ? layer.events : []) as ReadonlyArray<EventBinding>
    const slots = (Array.isArray(layer.slots) ? layer.slots : []) as ReadonlyArray<Slot>
    const typeLabel = isSubLayer ? 'sub-layer' : layerType
    const state: PropertyViewState<LayerFormMessage> = {
      isOpen: (id, byDefault) => model.sectionOpen[id] ?? byDefault,
      onToggleOpen: (id, byDefault) => LayerFormMessage.ToggledSection({ id, byDefault }),
      openDescription: model.openDescription,
      onToggleDescription: (id) => LayerFormMessage.ToggledDescription({ id }),
      onDismissDescription: LayerFormMessage.DismissedDescription(),
    }
    const field = (key: string) => (value: unknown) => LayerFormMessage.EditedField({ key, value })
    const autoBox = (checked: boolean, onToggle: (auto: boolean) => LayerFormMessage) =>
      h.label.class('flex items-center gap-1 text-[10px] text-gray-500 shrink-0 select-none').children(
        h.input
          .attr('type', 'checkbox')
          .checked(checked)
          .on('change', ({ checked: next }) => onToggle(next))
          .class('accent-[#4a8fc2]'),
        'auto',
      )
    return h.div
      .class('text-[12px] font-mono')
      .onMount(ResolveAspectRatio({ source: assetSource(registry, assetId, layerId) }).pipe(Mount.map((ratio) => LayerFormMessage.CompletedResolveAspectRatio({ ratio }))))
      .children(
        // The header: visibility, name, delete, and the type.
        h.div.class('mb-2 pb-1.5 border-b border-[#333]').children(
          h.div.class('flex items-center gap-2').children(
            h.input
              .attr('type', 'checkbox')
              .checked(layer.visible !== false)
              .on('change', ({ checked }) => LayerFormMessage.ToggledVisible({ visible: checked }))
              .class('accent-[#4a8fc2] shrink-0'),
            h.input
              .attr('type', 'text')
              .value(model.draftName ?? name)
              .on('input', ({ value }) => LayerFormMessage.UpdatedName({ name: value }))
              .on('blur', LayerFormMessage.BlurredName())
              .on('keydown', ({ key }) => (key === 'Enter' || key === 'Escape' ? LayerFormMessage.PressedKeyInName({ key }) : undefined))
              .class(
                'min-w-0 flex-1 bg-transparent border border-transparent rounded-sm px-1 py-0.5 text-[14px] font-semibold text-gray-200 outline-none hover:border-[#333] focus:border-[#4a8fc2] focus:bg-[#191919]',
              )
              .attr('aria-label', 'Object name'),
            h.button
              .on('click', LayerFormMessage.ClickedDelete())
              .class('bg-transparent border-0 cursor-pointer p-0 shrink-0 text-red-500 hover:text-red-400')
              .attr('title', 'Delete object')
              .children(
                h.svg
                  .attr('width', '14')
                  .attr('height', '14')
                  .attr('viewBox', '0 0 16 16')
                  .attr('fill', 'none')
                  .attr('stroke', 'currentColor')
                  .attr('stroke-width', '1.5')
                  .attr('stroke-linecap', 'round')
                  .attr('stroke-linejoin', 'round')
                  .children(h.path.attr('d', DELETE_ICON_PATH)),
              ),
          ),
          typeLabel &&
            h.div
              .class('flex gap-2 mt-1 ml-5')
              .children(
                h.span.class('text-[10px] uppercase tracking-wider text-gray-600 bg-[#222] border border-[#333] px-1.5 py-[1px] rounded-sm').children(typeLabel),
              ),
        ),

        !isSubLayer && assetId
          ? FieldRow(h, {
              label: 'Asset',
              children: assetType
                ? AssetSwapDropdown(h, {
                    key: `asset:${assetType}`,
                    props: { assetId, assetType, projectId },
                    onEmit: { Picked: ({ assetId: next }) => LayerFormMessage.PickedAsset({ assetId: next }) },
                  })
                : ReadonlyValue(h, assetId),
            })
          : null,

        !isSubLayer &&
          InspectorSection(h, {
            title: 'Transform',
            children: [
              FieldRow(h, {
                label: 'Fill',
                children: h.input
                  .attr('type', 'checkbox')
                  .checked(isFill)
                  .on('change', ({ checked }) => LayerFormMessage.ToggledFill({ fill: checked }))
                  .class('accent-[#4a8fc2]'),
              }),
              !isFill && FieldRow(h, { label: 'Position X', children: PositionAxisInput(h, { axis: 'x', value: explicit?.x ?? 0, onChange: field('transform.x') }) }),
              !isFill && FieldRow(h, { label: 'Position Y', children: PositionAxisInput(h, { axis: 'y', value: explicit?.y ?? 0, onChange: field('transform.y') }) }),
              !isFill &&
                FieldRow(h, {
                  label: 'Width %',
                  children: h.div.class('flex items-center gap-2').children(
                    RangedInput(h, {
                      value: typeof explicit?.width === 'number' ? explicit.width : 50,
                      ...steps('width'),
                      onChange: (width) => LayerFormMessage.ChangedWidth({ width }),
                    }),
                    autoBox(explicit?.width === 'auto', (auto) => LayerFormMessage.ToggledWidthAuto({ auto })),
                  ),
                }),
              !isFill &&
                FieldRow(h, {
                  label: 'Height %',
                  children: h.div.class('flex items-center gap-2').children(
                    RangedInput(h, {
                      value: typeof explicit?.height === 'number' ? explicit.height : 50,
                      ...steps('height'),
                      onChange: (height) => LayerFormMessage.ChangedHeight({ height }),
                    }),
                    autoBox(explicit?.height === 'auto', (auto) => LayerFormMessage.ToggledHeightAuto({ auto })),
                  ),
                }),
              FieldRow(h, { label: 'Rotation', children: RangedInput(h, { value: transform?.rotation ?? 0, ...steps('rotation'), onChange: field('transform.rotation') }) }),
              FieldRow(h, { label: 'Scale', children: RangedInput(h, { value: transform?.scale ?? 1, ...steps('scale'), onChange: field('transform.scale') }) }),
              !isFill && FieldRow(h, { label: 'Anchor', children: AnchorSelect(h, { value: explicit?.anchor, onChange: field('transform.anchor') }) }),
            ],
          }),

        !isSubLayer &&
          InspectorSection(h, {
            title: 'Appearance',
            children: [
              FieldRow(h, { label: 'Opacity', children: RangedInput(h, { value: appearance.opacity ?? 1, ...steps('opacity'), onChange: field('appearance.opacity') }) }),
              FieldRow(h, { label: 'Blend', children: BlendSelect(h, { value: appearance.blend ?? 'normal', onChange: field('appearance.blend') }) }),
              FieldRow(h, { label: 'Hue', children: RangedInput(h, { value: appearance.hue ?? 0, ...steps('hue'), onChange: field('appearance.hue') }) }),
              isMedia && FieldRow(h, { label: 'Fit', children: FitSelect(h, { value: appearance.fit ?? 'cover', onChange: field('appearance.fit') }) }),
            ],
          }),

        isMainMenuSystem && MainMenuConfigEditor(h, { props: { path, properties: props } }),

        ((layerSchema && sections.length > 0) || (layerType !== 'effect' && orphans.length > 0)) &&
          InspectorSection(h, {
            key: 'schema-properties',
            title: 'Properties',
            children: [
              ...sections.map((section) =>
                PropertySection(h, {
                  key: section.id,
                  section,
                  values: isMedia ? { ...MEDIA_PROPERTY_DEFAULTS, ...props } : props,
                  state,
                  onChange: (key, value) => LayerFormMessage.EditedSchemaProperty({ key, value }),
                }),
              ),
              layerType !== 'effect' &&
                orphans.length > 0 &&
                PropertySection(h, {
                  key: 'general',
                  section: buildGeneralSection(orphans),
                  values: Object.fromEntries(orphans),
                  state,
                  onChange: (key, value) => LayerFormMessage.EditedField({ key: `properties.${key}`, value }),
                }),
            ],
          }),

        isText && TextSection(h, { properties: props, registry, onChange: (key, value) => LayerFormMessage.EditedField({ key: `properties.${key}`, value }) }),

        layerType === 'effect' &&
          manifest &&
          Object.keys(manifest.properties).length > 0 &&
          InspectorSection(h, {
            key: 'manifest-properties',
            title: 'Properties',
            children: Object.entries(manifest.properties).map(([propName, schema]) =>
              FieldRow(h, {
                key: propName,
                label: propName,
                children: ManifestPropertyField(h, { schema, value: props[propName], onChange: field(`properties.${propName}`) }),
              }),
            ),
          }),

        layerType === 'glyph-group' &&
          slots.length > 0 &&
          SlotsSection(h, {
            slots,
            assetSelect: (slot, index) => {
              const slotEntry = registry ? registry[slot.asset] : undefined
              const slotType = slotEntry ? Option.getOrNull(decodeAssetType(slotEntry.type)) : null
              return slotType
                ? AssetSwapDropdown(h, {
                    key: `slot:${index}`,
                    props: { assetId: slot.asset, assetType: slotType, projectId },
                    onEmit: { Picked: ({ assetId: next }) => LayerFormMessage.PickedSlotAsset({ index, assetId: next }) },
                  })
                : null
            },
            onAppearance: (index, key, value) => LayerFormMessage.EditedSlotAppearance({ index, key, value }),
            onProperty: (index, key, value) => LayerFormMessage.EditedSlotProperty({ index, key, value }),
          }),

        EventsSection(h, { events, onChange: (next) => LayerFormMessage.EditedField({ key: 'events', value: next }) }),
      )
  },
})

export const LayerForm = LayerFormNoDeps.pipe(Component.provide(GetAssetLibrary.layer.pipe(Layer.provide(SceneApi.layer))))
