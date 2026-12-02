/**
 * The editor's grid: the top bar, then the hierarchy, the canvas and the
 * inspector once the scene has loaded (the old app/editor/page.tsx). It reads
 * the scene's status from EditorProvider, and guards links and a page unload
 * while the scene has unsaved changes.
 */
import { Mount, UiSchema } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Effect, Queue, Schema, Stream } from 'effect'
import { EditorProviderMessage, EditorProviderNoDeps } from './EditorProvider'
import { CanvasPanel } from './canvas/CanvasPanel'
import { EditorTopBar } from './EditorTopBar'
import { HierarchyPanel } from './hierarchy/HierarchyPanel'
import { InspectorPanel } from './inspector/InspectorPanel'

/**
 * While `dirty`, a plain left click on a link anywhere in the window is held
 * and reported, so the editor can ask to save first, and closing the page asks
 * the browser's leave prompt. The window's capture phase runs before the
 * router hears the click. Element and document events carry no target, so
 * this is a mount.
 */
export const GuardUnsavedChanges = Mount.makeStream('GuardUnsavedChanges', { args: { dirty: Schema.Boolean } }, (_node: HTMLElement, args, changes) =>
  Stream.callback<string>(
    Effect.fnUntraced(function* (queue) {
      let dirty = args.dirty
      const onClick = (event: MouseEvent) => {
        if (!dirty || event.defaultPrevented) return
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
        const target = event.target instanceof Element ? event.target : null
        const anchor = target?.closest('a[href]')
        if (!(anchor instanceof HTMLAnchorElement) || anchor.target === '_blank' || anchor.hasAttribute('download')) return
        const next = new URL(anchor.href, window.location.href)
        const current = new URL(window.location.href)
        const samePage = next.pathname === current.pathname && next.search === current.search
        if (next.href === current.href || (samePage && next.hash !== current.hash)) return
        event.preventDefault()
        event.stopPropagation()
        Queue.offerUnsafe(queue, next.href)
      }
      const onBeforeUnload = (event: BeforeUnloadEvent) => {
        if (!dirty) return
        event.preventDefault()
        event.returnValue = ''
      }
      yield* Effect.acquireRelease(
        Effect.sync(() => {
          window.addEventListener('click', onClick, true)
          window.addEventListener('beforeunload', onBeforeUnload)
        }),
        () =>
          Effect.sync(() => {
            window.removeEventListener('click', onClick, true)
            window.removeEventListener('beforeunload', onBeforeUnload)
          }),
      )
      yield* Stream.runForEach(changes, (next) =>
        Effect.sync(() => {
          dirty = next.dirty
        }),
      ).pipe(Effect.forkScoped)
    }),
  ),
)

export const EditorLayoutProps = Schema.Struct({ projectId: Schema.NullOr(Schema.String), sceneId: Schema.String })

export const EditorLayoutMessage = UiSchema.TaggedEnum({
  ClickedLinkWithUnsavedChanges: { href: Schema.String },
})

const LoadingNote = <M>(h: Html.H<M>, text: string) => h.p.class('text-gray-600 text-xs italic').children(text)

export const EditorLayout = Html.component({
  name: 'EditorLayout',
  props: EditorLayoutProps,
  model: Schema.Null,
  message: EditorLayoutMessage,
  reads: { provider: EditorProviderNoDeps },
}).make({
  init: () => null,
  update: {
    ClickedLinkWithUnsavedChanges: ($, { href }) => $.send(EditorProviderNoDeps, EditorProviderMessage.ClickedLinkWithUnsavedChanges({ href })),
  },
  view: (h) => {
    const { projectId, sceneId } = h.props
    const { status, error, dirty } = h.reads.provider
    const topBar = EditorTopBar(h, { projectId, sceneId, sceneName: h.reads.provider.scene?.name ?? sceneId, dirty })
    return h.div
      .class('editor-shell overflow-hidden bg-[#111] text-gray-300')
      .onMount(GuardUnsavedChanges({ dirty }).pipe(Mount.map((href) => EditorLayoutMessage.ClickedLinkWithUnsavedChanges({ href }))))
      .children(
        status === 'loading'
          ? [
              topBar,
              h.section
                .key('hierarchy-loading')
                .class('bg-[#1a1a1a] overflow-auto p-2')
                .attr('style', 'grid-area: hierarchy;')
                .children(LoadingNote(h, 'Loading...')),
              h.section
                .key('canvas-loading')
                .class('bg-black grid place-items-center')
                .attr('style', 'grid-area: canvas;')
                .children(LoadingNote(h, 'Loading scene...')),
              h.section
                .key('inspector-loading')
                .class('bg-[#1a1a1a] overflow-auto p-2')
                .attr('style', 'grid-area: inspector;')
                .children(LoadingNote(h, 'Loading...')),
            ]
          : status === 'failed'
            ? [
                topBar,
                h.section
                  .key('error')
                  .class('bg-[#1a1a1a] p-4')
                  .attr('style', 'grid-column: 1 / -1; grid-row: 2;')
                  .children(h.p.class('text-red-400 text-sm').children(error ?? '')),
              ]
            : [
                topBar,
                HierarchyPanel(h, { props: { projectId, sceneId } }),
                CanvasPanel(h, {}),
                InspectorPanel(h, {}),
              ],
      )
  },
})
