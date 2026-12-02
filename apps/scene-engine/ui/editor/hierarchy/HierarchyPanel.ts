/**
 * The layer tree (the old HierarchyPanel and HierarchyRow): select, collapse,
 * lock and drag layers, and open the Add layer dialog. Above the Scene Agent
 * panel, at 25% or 50% of the column. The scene and the selection are
 * EditorProvider's: this panel keeps only which rows are collapsed, the drop
 * marker, the open dialog and the pane size.
 */
import { UiSchema, type View } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Schema } from 'effect'
import type { SceneJson } from '@/types/scene'
import { PiAgentChatPanel } from '../agent/PiAgentChatPanel'
import { EditorProviderMessage, EditorProviderNoDeps } from '../EditorProvider'
import { LayerDoc, resolveLayer } from '../domain/scene-ops'
import { AddLayerDialog } from './AddLayerDialog'

const LAYER_PATH_TYPE = 'application/x-layer-path'

const PaneSize = Schema.Literals(['quarter', 'half'])
type PaneSize = typeof PaneSize.Type

const PANE_OPTIONS: ReadonlyArray<{ readonly id: PaneSize; readonly label: string; readonly basis: string }> = [
  { id: 'quarter', label: '25%', basis: '25%' },
  { id: 'half', label: '50%', basis: '50%' },
]

const DropRegion = Schema.Literals(['before', 'after', 'into'])
type DropRegion = typeof DropRegion.Type

export const HierarchyPanelProps = Schema.Struct({ projectId: Schema.NullOr(Schema.String), sceneId: Schema.String })

export const HierarchyPanelModel = Schema.Struct({
  collapsed: Schema.Array(Schema.String),
  dropIndicator: Schema.NullOr(Schema.Struct({ path: Schema.String, region: DropRegion })),
  addTarget: Schema.NullOr(Schema.Struct({ parentPath: Schema.String, insertIndex: Schema.Number })),
  paneSize: PaneSize,
})
export type HierarchyPanelModel = typeof HierarchyPanelModel.Type

export const HierarchyPanelMessage = UiSchema.TaggedEnum({
  ClickedPaneSize: { size: PaneSize },
  ClickedAddTopLevel: {},
  ClickedAddChild: { path: Schema.String },
  ClickedRow: { path: Schema.String },
  ClickedRowToggle: { path: Schema.String },
  ClickedRowLock: { path: Schema.String },
  DraggedOverRow: { path: Schema.String, region: DropRegion },
  LeftRowWithDrag: {},
  DroppedOnRow: { path: Schema.String, region: DropRegion, fromPath: Schema.String },
  PickedLayerInAddDialog: { layer: LayerDoc },
  RequestedCloseAddDialog: {},
})

/** Where a pointer at `y` of a row `height` tall drops: a group row takes drops into it in its middle half. */
const regionAt = (y: number, height: number, isGroup: boolean): DropRegion => {
  if (isGroup) {
    if (y < height * 0.25) return 'before'
    if (y > height * 0.75) return 'after'
    return 'into'
  }
  return y < height / 2 ? 'before' : 'after'
}

/** The path a layer dropped in `region` of the row at `targetPath` moves to. */
const dropPath = (scene: SceneJson, targetPath: string, region: DropRegion): string => {
  if (region === 'into') {
    const children = resolveLayer(scene, targetPath)?.children
    return `${targetPath}.children.${Array.isArray(children) ? children.length : 0}`
  }
  if (region === 'before') return targetPath
  const parts = targetPath.split('.children.')
  parts[parts.length - 1] = String(Number(parts[parts.length - 1]) + 1)
  return parts.join('.children.')
}

const childCount = (layer: Record<string, unknown> | null) => (Array.isArray(layer?.children) ? layer.children.length : 0)

const layerLabel = (layer: Record<string, unknown>) => (typeof layer.name === 'string' ? layer.name : String(layer.id))

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

const Row = (
  h: Html.H<typeof HierarchyPanelMessage.Type>,
  options: {
    readonly key: string
    readonly layer: Record<string, unknown>
    readonly depth: number
    readonly model: HierarchyPanelModel
    readonly selectedPath: string | null
  },
): View.Content<typeof HierarchyPanelMessage.Type> => {
  const { key: path, layer, depth, model, selectedPath } = options
  const children = Array.isArray(layer.children) ? layer.children.filter(isRecord) : []
  const hasChildren = children.length > 0
  const isCollapsed = model.collapsed.includes(path)
  const isLocked = layer.locked === true
  const isGroup = Array.isArray(layer.children)
  const typeLabel = typeof layer.type === 'string' ? layer.type : layer.layer ? 'sub-layer' : ''
  const label = layerLabel(layer)
  const drop = model.dropIndicator?.path === path ? model.dropIndicator.region : null
  return h.li.key(path).children(
    h.div
      .class(
        `relative flex items-center gap-1 py-1 px-1 cursor-default select-none text-[12px] font-mono
          ${selectedPath === path ? 'bg-[#1d3247] outline outline-1 outline-[#2a6da3]' : 'hover:bg-[#222]'}
          ${layer.visible === false ? 'opacity-40' : ''}
          ${isLocked ? 'opacity-40' : ''}
          ${drop === 'into' ? 'bg-[rgba(255,216,77,0.18)] outline outline-1 outline-[#ffd84d]' : ''}
        `,
      )
      .attr('style', `padding-left: ${depth * 14 + 4}px;`)
      .attr('data-path', path)
      .on('click', HierarchyPanelMessage.ClickedRow({ path }))
      .draggable({ [LAYER_PATH_TYPE]: path }, { effectAllowed: 'move' })
      .dropTarget({ accepts: [LAYER_PATH_TYPE], dropEffect: 'move' })
      .on('dragover', ({ y, height }) => {
        const region = regionAt(y, height, isGroup)
        return model.dropIndicator?.path === path && model.dropIndicator.region === region
          ? undefined
          : HierarchyPanelMessage.DraggedOverRow({ path, region })
      })
      .on('dragleave', HierarchyPanelMessage.LeftRowWithDrag())
      .on('drop', ({ y, height, data }) => {
        const fromPath = data[LAYER_PATH_TYPE]
        return HierarchyPanelMessage.DroppedOnRow({ path, region: regionAt(y, height, isGroup), fromPath: fromPath ?? '' })
      })
      .children(
        drop === 'before' && h.div.class('absolute left-0 right-0 top-[-1px] h-0.5 bg-[#ffd84d] pointer-events-none'),
        drop === 'after' && h.div.class('absolute left-0 right-0 bottom-[-1px] h-0.5 bg-[#ffd84d] pointer-events-none'),
        hasChildren
          ? h.button
              .class('bg-transparent border-0 text-gray-300 text-xs w-3.5 text-center shrink-0 cursor-pointer p-0')
              .on('click', HierarchyPanelMessage.ClickedRowToggle({ path }))
              .children(isCollapsed ? '▶' : '▼')
          : h.span.class('w-3.5 shrink-0'),
        h.span
          .class('text-gray-100 flex-1 overflow-hidden text-ellipsis whitespace-nowrap')
          .children(label, ' ', h.span.class('text-gray-400').children(`[${typeLabel}]`)),
        h.button
          .attr('type', 'button')
          .class('h-4 w-4 shrink-0 border border-[#444] bg-[#242424] text-[11px] leading-none text-gray-100 hover:bg-[#303030] active:translate-y-px')
          .attr('aria-label', `${isLocked ? 'Unlock' : 'Lock'} ${label} on canvas`)
          .on('click', HierarchyPanelMessage.ClickedRowLock({ path }))
          .children(isLocked ? '🔒' : '🔓'),
        layer.type === 'group' &&
          h.button
            .attr('type', 'button')
            .class('h-4 w-4 shrink-0 border border-[#444] bg-[#242424] text-[11px] leading-none text-gray-100 hover:bg-[#303030] active:translate-y-px')
            .attr('aria-label', `Add child layer to ${label}`)
            .on('click', HierarchyPanelMessage.ClickedAddChild({ path }))
            .children('+'),
      ),
    hasChildren &&
      !isCollapsed &&
      h.ul.class('list-none p-0 m-0').children(children.map((child, i) => Row(h, { key: `${path}.children.${i}`, layer: child, depth: depth + 1, model, selectedPath }))),
  )
}

export const HierarchyPanel = Html.component({
  name: 'HierarchyPanel',
  props: HierarchyPanelProps,
  model: HierarchyPanelModel,
  message: HierarchyPanelMessage,
  reads: { provider: EditorProviderNoDeps },
}).make({
  init: () => ({ collapsed: [], dropIndicator: null, addTarget: null, paneSize: 'quarter' }),
  update: {
    ClickedPaneSize: ($, { size }) => $.evolve({ paneSize: size }),
    ClickedAddTopLevel: ($) => $.evolve({ addTarget: { parentPath: '', insertIndex: $.reads.provider.scene?.objects.length ?? 0 } }),
    ClickedAddChild: ($, { path }) => {
      const scene = $.reads.provider.scene
      return $.evolve({
        collapsed: (collapsed) => collapsed.filter((p) => p !== path),
        addTarget: { parentPath: path, insertIndex: scene ? childCount(resolveLayer(scene, path)) : 0 },
      })
    },
    ClickedRow: ($, { path }) => $.send(EditorProviderNoDeps, EditorProviderMessage.PickedLayer({ path })),
    ClickedRowToggle: ($, { path }) =>
      $.evolve({ collapsed: (collapsed) => (collapsed.includes(path) ? collapsed.filter((p) => p !== path) : [...collapsed, path]) }),
    ClickedRowLock: ($, { path }) => {
      const scene = $.reads.provider.scene
      if (!scene) return $.model
      const locked = resolveLayer(scene, path)?.locked === true
      return $.send(EditorProviderNoDeps, EditorProviderMessage.EditedLayer({ path, patch: { locked: !locked } }))
    },
    DraggedOverRow: ($, { path, region }) => $.evolve({ dropIndicator: { path, region } }),
    LeftRowWithDrag: ($) => ($.model.dropIndicator === null ? $.model : $.evolve({ dropIndicator: null })),
    DroppedOnRow: ($, { path, region, fromPath }) => {
      const scene = $.reads.provider.scene
      const cleared = $.evolve({ dropIndicator: null })
      return fromPath && scene
        ? cleared.send(EditorProviderNoDeps, EditorProviderMessage.MovedLayer({ fromPath, toPath: dropPath(scene, path, region) }))
        : cleared
    },
    PickedLayerInAddDialog: ($, { layer }) => {
      const target = $.model.addTarget
      if (!target) return $.model
      return $.evolve({ addTarget: null }).send(
        EditorProviderNoDeps,
        EditorProviderMessage.AddedLayer({ parentPath: target.parentPath, index: target.insertIndex, layer }),
      )
    },
    RequestedCloseAddDialog: ($) => $.evolve({ addTarget: null }),
  },
  view: (h, model) => {
    const { scene, selectedPath } = h.reads.provider
    if (!scene) {
      return h.section
        .class('bg-[#1a1a1a] overflow-auto p-2')
        .attr('style', 'grid-area: hierarchy;')
        .children(
          h.p.class('text-gray-600 text-xs italic mb-3').children('Loading...'),
          h.h3.class('text-[13px] uppercase tracking-wide text-gray-100 font-bold mb-2').children('Hierarchy'),
          h.p.class('text-gray-600 text-xs italic').children('Loading...'),
        )
    }
    const basis = PANE_OPTIONS.find((option) => option.id === model.paneSize)?.basis ?? '25%'
    const layers: ReadonlyArray<unknown> = scene.objects
    return h.section
      .class('flex min-h-0 flex-col gap-2 overflow-hidden bg-[#1a1a1a] p-2')
      .attr('style', 'grid-area: hierarchy;')
      .children(
        h.div
          .class('flex min-h-[136px] shrink-0 flex-col overflow-hidden border border-[#262626] bg-[#181818] p-2')
          .attr('style', `flex-basis: ${basis};`)
          .children(
            h.div.class('mb-2 flex shrink-0 items-center justify-between gap-2').children(
              h.h3.class('m-0 text-[13px] font-bold uppercase tracking-wide text-gray-100').children('Hierarchy'),
              h.div.class('flex shrink-0 items-center gap-1.5').children(
                h.div.class('grid h-6 grid-cols-2 border border-[#333] bg-[#141414] p-0.5').children(
                  PANE_OPTIONS.map((option) => {
                    const active = model.paneSize === option.id
                    return h.button
                      .key(option.id)
                      .attr('type', 'button')
                      .attr('aria-pressed', active ? 'true' : 'false')
                      .on('click', HierarchyPanelMessage.ClickedPaneSize({ size: option.id }))
                      .class(
                        `h-5 px-1.5 text-[10px] font-bold leading-none ${
                          active ? 'bg-[#303844] text-gray-100' : 'text-gray-500 hover:bg-[#202020] hover:text-gray-300'
                        }`,
                      )
                      .children(option.label)
                  }),
                ),
                h.button
                  .attr('type', 'button')
                  .on('click', HierarchyPanelMessage.ClickedAddTopLevel())
                  .class('h-5 w-5 border border-[#4a4a4a] bg-[#242424] text-sm leading-none text-gray-100 hover:bg-[#303030] active:translate-y-px')
                  .attr('aria-label', 'Add top-level layer')
                  .children('+'),
              ),
            ),
            h.div
              .class('min-h-0 flex-1 overflow-auto pr-1')
              .children(
                h.ul
                  .class('m-0 list-none p-0')
                  .children(layers.flatMap((layer, i) => (isRecord(layer) ? [Row(h, { key: String(i), layer, depth: 0, model, selectedPath })] : []))),
              ),
          ),
        PiAgentChatPanel(h, { props: { projectId: h.props.projectId, sceneId: h.props.sceneId } }),
        model.addTarget &&
          AddLayerDialog(h, {
            key: `${model.addTarget.parentPath}:${model.addTarget.insertIndex}`,
            props: { parentPath: model.addTarget.parentPath },
            onEmit: {
              Picked: ({ layer }) => HierarchyPanelMessage.PickedLayerInAddDialog({ layer }),
              RequestedClose: () => HierarchyPanelMessage.RequestedCloseAddDialog(),
            },
          }),
      )
  },
})
