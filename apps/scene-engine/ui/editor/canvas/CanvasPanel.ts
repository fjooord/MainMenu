/**
 * The canvas (the old CanvasPanel, its canvas hooks and SelectionOverlay): the
 * scene drawn by the renderer at 1440 x 1080, scaled to fit the panel, with a
 * box and resize handles on the selected layer. A click selects the layer
 * under the pointer, and a second click on the same spot selects one level
 * deeper. Drag a layer to move it, drag a handle to resize it, and press an
 * arrow key to nudge it.
 *
 * The renderer, the hit test and the pointer drags need the DOM, so one mount
 * on the stage does them and reports each result as a message. The scene and
 * the selection stay EditorProvider's: each move is an edit sent to it.
 */
import { Mount, UiSchema } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Effect, Queue, Schema, Stream } from 'effect'
import { pickScenePathAt } from '@/lib/hit-test'
import { resolveDragTarget } from '@/lib/drag-target'
import { resolveObjectEl } from '@/lib/path'
import { applyResizeDelta, HandleId } from '@/lib/resize-math'
import { applyDragDelta, NAMED_X, NAMED_Y } from '@/lib/transform-units'
import { PostProcessingSettings, type SceneJson, type TransformExplicit } from '@/types/scene'
import { EditorProviderMessage, EditorProviderNoDeps } from '../EditorProvider'
import { hitStack, isPathLocked, Patch, resolveLayer, SceneDoc } from '../domain/scene-ops'
import { logAssetFailures } from '../../shared/asset-failures'

const STAGE_W = 1440
const STAGE_H = 1080
const MOVE_THRESHOLD = 3
const NUDGE_STEP = 1
const NUDGE_SHIFT_STEP = 5

const Box = Schema.Struct({ left: Schema.Number, top: Schema.Number, width: Schema.Number, height: Schema.Number })
type Box = typeof Box.Type

const CanvasPanelModel = Schema.Struct({
  frame: Schema.NullOr(Schema.Struct({ width: Schema.Number, height: Schema.Number })),
  box: Schema.NullOr(Box),
  /** Where the last click on the stage was, so a second click there selects one level deeper. */
  drillCursor: Schema.NullOr(Schema.Struct({ x: Schema.Number, y: Schema.Number })),
})

export const CanvasPanelMessage = UiSchema.TaggedEnum({
  MeasuredFrame: { width: Schema.Number, height: Schema.Number },
  MeasuredSelection: { box: Schema.NullOr(Box) },
  ClickedStage: { path: Schema.NullOr(Schema.String), x: Schema.Number, y: Schema.Number },
  DraggedLayer: { path: Schema.String, patch: Patch },
  ResizedLayer: { path: Schema.String, patch: Patch },
  NudgedLayer: { path: Schema.String, patch: Patch },
})
type CanvasPanelMessage = typeof CanvasPanelMessage.Type

const isEditableTarget = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)

const explicitTransform = (scene: SceneJson, path: string): TransformExplicit | null => {
  const transform = resolveLayer(scene, path)?.transform
  if (typeof transform !== 'object' || transform === null || ('mode' in transform && transform.mode === 'fill')) return null
  return transform as TransformExplicit
}

const axisX = (t: TransformExplicit) => (typeof t.x === 'number' ? t.x : (NAMED_X[t.x] ?? 0))
const axisY = (t: TransformExplicit) => (typeof t.y === 'number' ? t.y : (NAMED_Y[t.y] ?? 0))

const anchorOffsetX = (t: TransformExplicit) => {
  if (typeof t.x === 'string' && t.x in NAMED_X) return (NAMED_X[t.x] ?? 0) / 100
  const anchor = t.anchor ?? 'top-left'
  return anchor.includes('left') ? 0 : anchor.includes('right') ? 1 : 0.5
}

const anchorOffsetY = (t: TransformExplicit) => {
  if (typeof t.y === 'string' && t.y in NAMED_Y) return (NAMED_Y[t.y] ?? 0) / 100
  const anchor = t.anchor ?? 'top-left'
  return anchor.includes('top') ? 0 : anchor.includes('bottom') ? 1 : 0.5
}

const decodeHandle = Schema.decodeUnknownOption(HandleId)

/**
 * Draws the scene into the stage, fits the stage to the panel, measures the
 * selected layer's box, and turns clicks, drags, handle drags and arrow keys
 * into messages. Window listeners take a drag's moves and the arrow keys, as
 * the old hooks did: an arrow key in a field (a slider included) is the
 * field's, which the document key payload cannot tell.
 */
const TrackStage = Mount.makeStream(
  'TrackStage',
  { args: { scene: SceneDoc, postProcessing: Schema.optional(PostProcessingSettings), selectedPath: Schema.NullOr(Schema.String) } },
  (stage: HTMLDivElement, initial, changes) =>
    Stream.callback<CanvasPanelMessage>(
      Effect.fnUntraced(function* (queue) {
        const frame = stage.parentElement
        const panel = frame?.parentElement ?? null
        let current = initial
        let suppressClick = false
        let lastBox: Box | null = null
        let disposed = false
        const emit = (message: CanvasPanelMessage) => Queue.offerUnsafe(queue, message)
        const onAssetError = yield* logAssetFailures()

        const measureSelection = () => {
          const { scene, selectedPath } = current
          const el = frame && selectedPath ? resolveObjectEl(scene, selectedPath, stage) : null
          let box: Box | null = null
          if (frame && el) {
            const frameRect = frame.getBoundingClientRect()
            const rect = el.getBoundingClientRect()
            box = { left: rect.left - frameRect.left, top: rect.top - frameRect.top, width: rect.width, height: rect.height }
          }
          const same =
            box === lastBox ||
            (box !== null && lastBox !== null && box.left === lastBox.left && box.top === lastBox.top && box.width === lastBox.width && box.height === lastBox.height)
          if (same) return
          lastBox = box
          emit(CanvasPanelMessage.MeasuredSelection({ box }))
        }

        const fit = () => {
          if (!panel) return
          const scale = Math.min(panel.clientWidth / STAGE_W, panel.clientHeight / STAGE_H)
          stage.style.transform = `scale(${scale})`
          emit(CanvasPanelMessage.MeasuredFrame({ width: STAGE_W * scale, height: STAGE_H * scale }))
        }

        // One render at a time, always of the latest scene.
        let rendering = false
        let renderAgain = false
        const render = () => {
          if (rendering) {
            renderAgain = true
            return
          }
          rendering = true
          renderAgain = false
          const { scene, postProcessing } = current
          import('@/renderer/scene-renderer')
            .then(({ renderScene }) => (disposed ? undefined : renderScene(scene, stage, { events: false, postProcessing, onAssetError })))
            .catch((error: unknown) => console.error('[CanvasPanel] render failed', error))
            .finally(() => {
              rendering = false
              if (disposed) return
              if (renderAgain) render()
              else measureSelection()
            })
        }

        const startDrag = (startX: number, startY: number, onMove: (dx: number, dy: number, shift: boolean) => void) => {
          let moved = false
          const move = (event: MouseEvent) => {
            const dx = event.clientX - startX
            const dy = event.clientY - startY
            if (!moved && Math.hypot(dx, dy) < MOVE_THRESHOLD) return
            moved = true
            onMove(dx, dy, event.shiftKey)
          }
          const up = () => {
            window.removeEventListener('mousemove', move)
            window.removeEventListener('mouseup', up)
            stopDrag = null
            if (moved) suppressClick = true
          }
          stopDrag = up
          window.addEventListener('mousemove', move)
          window.addEventListener('mouseup', up)
        }
        let stopDrag: (() => void) | null = null

        const onStageMouseDown = (event: MouseEvent) => {
          if (event.button !== 0) return
          const { scene } = current
          const cmd = event.metaKey || event.ctrlKey
          const hit = pickScenePathAt(event, { cmd, stageEl: stage, isPathLocked: (path) => isPathLocked(scene, path) })
          if (!hit) return
          const target = resolveDragTarget(scene, hit)
          if (!target) return
          const rect = stage.getBoundingClientRect()
          const start = target.object.transform as TransformExplicit
          startDrag(event.clientX, event.clientY, (dx, dy) => {
            const next = applyDragDelta(start, dx, dy, rect.width, rect.height)
            emit(CanvasPanelMessage.DraggedLayer({ path: target.path, patch: { transform: { x: next.x, y: next.y } } }))
          })
        }

        const onFrameMouseDown = (event: MouseEvent) => {
          const handleEl = event.target instanceof Element ? event.target.closest('[data-handle]') : null
          const handle = handleEl ? decodeHandle(handleEl.getAttribute('data-handle')) : null
          if (!handle || handle._tag === 'None') return
          event.stopPropagation()
          const { scene, selectedPath } = current
          if (event.button !== 0 || !selectedPath) return
          const el = resolveObjectEl(scene, selectedPath, stage)
          const t = explicitTransform(scene, selectedPath)
          if (!el || !t) return
          const rect = stage.getBoundingClientRect()
          const elRect = el.getBoundingClientRect()
          const start = {
            x: axisX(t),
            y: axisY(t),
            width: typeof t.width === 'number' ? t.width : (elRect.width / Math.max(rect.width, 1)) * 100,
            height: typeof t.height === 'number' ? t.height : (elRect.height / Math.max(rect.height, 1)) * 100,
            anchorOffsetX: anchorOffsetX(t),
            anchorOffsetY: anchorOffsetY(t),
          }
          const path = selectedPath
          startDrag(event.clientX, event.clientY, (dx, dy, shift) => {
            const dxPct = (dx / Math.max(rect.width, 1)) * 100
            const dyPct = (dy / Math.max(rect.height, 1)) * 100
            const next = applyResizeDelta(start, handle.value, { dxPct, dyPct }, { aspectLock: shift })
            emit(CanvasPanelMessage.ResizedLayer({ path, patch: { transform: { x: next.x, y: next.y, width: next.width, height: next.height } } }))
          })
        }

        // The browser's own image drag would take over the pointer after the first step.
        const onStageDragStart = (event: DragEvent) => event.preventDefault()

        const onStageClick = (event: MouseEvent) => {
          if (suppressClick) {
            suppressClick = false
            return
          }
          const { scene } = current
          const cmd = event.metaKey || event.ctrlKey
          const path = pickScenePathAt(event, { cmd, stageEl: stage, isPathLocked: (p) => isPathLocked(scene, p) })
          emit(CanvasPanelMessage.ClickedStage({ path, x: event.clientX, y: event.clientY }))
        }

        const onKeyDown = (event: KeyboardEvent) => {
          const { scene, selectedPath } = current
          if (!selectedPath || isEditableTarget(event.target)) return
          const dx = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0
          const dy = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0
          if (dx === 0 && dy === 0) return
          const t = explicitTransform(scene, selectedPath)
          if (!t) return
          event.preventDefault()
          const step = event.shiftKey ? NUDGE_SHIFT_STEP : NUDGE_STEP
          const transform: Record<string, number> = {}
          if (dx !== 0) transform.x = Number((axisX(t) + dx * step).toFixed(2))
          if (dy !== 0) transform.y = Number((axisY(t) + dy * step).toFixed(2))
          emit(CanvasPanelMessage.NudgedLayer({ path: selectedPath, patch: { transform } }))
        }

        yield* Effect.acquireRelease(
          Effect.sync(() => {
            const panelObserver = panel ? new ResizeObserver(fit) : null
            if (panel) panelObserver?.observe(panel)
            const frameObserver = frame ? new ResizeObserver(measureSelection) : null
            if (frame) frameObserver?.observe(frame)
            window.addEventListener('resize', fit)
            stage.addEventListener('mousedown', onStageMouseDown)
            stage.addEventListener('click', onStageClick)
            stage.addEventListener('dragstart', onStageDragStart)
            frame?.addEventListener('mousedown', onFrameMouseDown)
            window.addEventListener('keydown', onKeyDown)
            fit()
            render()
            return { panelObserver, frameObserver }
          }),
          ({ panelObserver, frameObserver }) =>
            Effect.sync(() => {
              disposed = true
              panelObserver?.disconnect()
              frameObserver?.disconnect()
              window.removeEventListener('resize', fit)
              stage.removeEventListener('mousedown', onStageMouseDown)
              stage.removeEventListener('click', onStageClick)
              stage.removeEventListener('dragstart', onStageDragStart)
              frame?.removeEventListener('mousedown', onFrameMouseDown)
              window.removeEventListener('keydown', onKeyDown)
              stopDrag?.()
            }),
        )

        yield* Stream.runForEach(changes, (next) =>
          Effect.sync(() => {
            const redraw = next.scene !== current.scene || next.postProcessing !== current.postProcessing
            current = next
            if (redraw) render()
            else if (!rendering) measureSelection()
          }),
        ).pipe(Effect.forkScoped)
      }),
    ),
)

const HANDLE_BASE = 'position: absolute; width: 8px; height: 8px; background: #ffd84d; border: 1px solid #fff; box-sizing: border-box; pointer-events: auto;'

const HANDLES: ReadonlyArray<{ readonly id: HandleId; readonly style: string; readonly cursor: string }> = [
  { id: 'nw', style: 'left: -4px; top: -4px;', cursor: 'nwse-resize' },
  { id: 'n', style: 'left: 50%; top: -4px; transform: translateX(-50%);', cursor: 'ns-resize' },
  { id: 'ne', style: 'right: -4px; top: -4px;', cursor: 'nesw-resize' },
  { id: 'e', style: 'right: -4px; top: 50%; transform: translateY(-50%);', cursor: 'ew-resize' },
  { id: 'se', style: 'right: -4px; bottom: -4px;', cursor: 'nwse-resize' },
  { id: 's', style: 'left: 50%; bottom: -4px; transform: translateX(-50%);', cursor: 'ns-resize' },
  { id: 'sw', style: 'left: -4px; bottom: -4px;', cursor: 'nesw-resize' },
  { id: 'w', style: 'left: -4px; top: 50%; transform: translateY(-50%);', cursor: 'ew-resize' },
]

const CanvasPanelDef = Html.component({
  name: 'CanvasPanel',
  model: CanvasPanelModel,
  message: CanvasPanelMessage,
  reads: { provider: EditorProviderNoDeps },
})

const editLayer = CanvasPanelDef.update(($, message) =>
  'patch' in message ? $.send(EditorProviderNoDeps, EditorProviderMessage.EditedLayer({ path: message.path, patch: message.patch })) : $.model,
)

export const CanvasPanel = CanvasPanelDef.make({
  init: () => ({ frame: null, box: null, drillCursor: null }),
  update: {
    MeasuredFrame: ($, { width, height }) => $.evolve({ frame: { width, height } }),
    MeasuredSelection: ($, { box }) => $.evolve({ box }),
    ClickedStage: ($, { path, x, y }) => {
      if (!path) return $.evolve({ drillCursor: null }).send(EditorProviderNoDeps, EditorProviderMessage.ClearedSelection())
      const stack = hitStack(path)
      const { drillCursor } = $.model
      const { selectedPath } = $.reads.provider
      const sameSpot = drillCursor !== null && Math.abs(x - drillCursor.x) <= 3 && Math.abs(y - drillCursor.y) <= 3
      const index = sameSpot && selectedPath ? stack.indexOf(selectedPath) : -1
      const depth = index >= 0 ? Math.min(index + 1, stack.length - 1) : 0
      return $.evolve({ drillCursor: { x, y } }).send(EditorProviderNoDeps, EditorProviderMessage.PickedLayer({ path: stack[depth] ?? path }))
    },
    DraggedLayer: editLayer,
    ResizedLayer: editLayer,
    NudgedLayer: editLayer,
  },
  view: (h, model) => {
    const { scene, project, selectedPath } = h.reads.provider
    const { frame, box } = model
    const stage = h.div
      .key('stage')
      .attr('style', `width: ${STAGE_W}px; height: ${STAGE_H}px; position: relative; transform-origin: top left; background: rgb(0, 0, 0);`)
    return h.section
      .class('bg-black relative overflow-hidden grid place-items-center')
      .attr('style', 'grid-area: canvas;')
      .children(
        h.div
          .class('editor-stage-frame')
          .attr(
            'style',
            frame
              ? `width: ${frame.width}px; height: ${frame.height}px;`
              : 'left: 50%; top: 50%; width: 0px; height: 0px; transform: translate(-50%, -50%);',
          )
          .children(
            scene ? stage.onMount(TrackStage({ scene, postProcessing: project?.postProcessing, selectedPath })) : stage,
            box &&
              h.div
                .key('selection')
                .attr(
                  'style',
                  `position: absolute; left: ${box.left}px; top: ${box.top}px; width: ${box.width}px; height: ${box.height}px; pointer-events: none; outline: 2px solid #ffd84d; outline-offset: 2px; box-shadow: 0 0 0 4px rgba(255, 216, 77, 0.18);`,
                )
                .children(HANDLES.map((handle) => h.div.key(handle.id).attr('data-handle', handle.id).attr('style', `${HANDLE_BASE} ${handle.style} cursor: ${handle.cursor};`))),
          ),
      )
  },
})
