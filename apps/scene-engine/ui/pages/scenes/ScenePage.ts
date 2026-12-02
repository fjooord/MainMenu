/**
 * The scene preview at /scenes/:id (the old app/scenes/[id]/page.tsx): the
 * scene, live, scaled to fit the window. A scene's own links open other
 * scenes here. Exit Preview, or Escape, goes back to `returnTo`, the
 * project, or the dashboard.
 */
import { Command, Component, Mount, Router, UiSchema } from '@effect/ui'
import { Html, HtmlSubscription } from '@effect/ui/html'
import { Effect, Layer, Option, Queue, Schema, Stream } from 'effect'
import { AsyncResult } from 'effect/reactivity'
import { PostProcessingSettings } from '@/types/scene'
import { SceneDoc } from '../../editor/domain/scene-ops'
import { GetScene } from '../../editor/queries/GetScene'
import { GetProject } from '../../queries/GetProject'
import { AppRoute } from '../../routes'
import { SceneApi } from '../../shared/api'
import { logAssetFailures } from '../../shared/asset-failures'

const STAGE_W = 1440
const STAGE_H = 1080

/** Loads the project's registry, draws the scene with its runtime, and keeps the stage fitted to the window. Reports each scene the runtime opens. */
const RenderPreview = Mount.makeStream(
  'RenderPreview',
  { args: { scene: SceneDoc, projectId: Schema.NullOr(Schema.String), postProcessing: Schema.optional(PostProcessingSettings) } },
  (stage: HTMLDivElement, { scene, projectId, postProcessing }) =>
    Stream.callback<string>(
      Effect.fnUntraced(function* (queue) {
        const wrap = stage.parentElement
        const onAssetError = yield* logAssetFailures()
        let cancelled = false
        const fit = () => {
          if (!wrap) return
          stage.style.transform = `scale(${Math.min(wrap.clientWidth / STAGE_W, wrap.clientHeight / STAGE_H)})`
        }
        yield* Effect.acquireRelease(
          Effect.sync(() => {
            const observer = wrap ? new ResizeObserver(fit) : null
            if (wrap) observer?.observe(wrap)
            fit()
            if (projectId) window.MELEE_PROJECT_ID = projectId
            Promise.all([import('@/renderer/scene-renderer'), import('@/renderer/asset-registry')])
              .then(async ([{ renderScene }, { loadRegistry }]) => {
                await loadRegistry({ projectId })
                if (cancelled) return
                await renderScene(scene, stage, {
                  projectId,
                  postProcessing,
                  runtime: { projectId, navigate: (sceneId) => Queue.offerUnsafe(queue, sceneId) },
                  onAssetError,
                })
              })
              .catch((error: unknown) => console.error(error))
            return observer
          }),
          (observer) =>
            Effect.sync(() => {
              cancelled = true
              observer?.disconnect()
            }),
        )
      }),
    ),
)

const ScenePageProps = Schema.Struct({ id: Schema.String, projectId: Schema.NullOr(Schema.String), returnTo: Schema.NullOr(Schema.String) })
type ScenePageProps = typeof ScenePageProps.Type

export const ScenePageMessage = UiSchema.TaggedEnum({
  ClickedExit: {},
  PressedEscape: {},
  RequestedScene: { sceneId: Schema.String },
})

/** `returnTo` when it is a path on this site. */
const safeReturnTo = (returnTo: string | null) => (returnTo?.startsWith('/') && !returnTo.startsWith('//') ? returnTo : null)

const exitRoute = (props: ScenePageProps): AppRoute => {
  const back = safeReturnTo(props.returnTo)
  const href = back ?? (props.projectId ? `/projects/${encodeURIComponent(props.projectId)}` : '/')
  return Option.getOrElse(AppRoute.parse(href), () => AppRoute.Dashboard())
}

const ScenePageDef = Html.component({
  name: 'ScenePage',
  props: ScenePageProps,
  model: Schema.Null,
  message: ScenePageMessage,
  queries: {
    scene: { query: GetScene, args: ({ props }) => ({ sceneId: props.id, projectId: props.projectId }) },
    project: { query: GetProject, args: ({ props }) => (props.projectId ? { projectId: props.projectId } : undefined) },
  },
})

const exit = ScenePageDef.update(($) => $.run(Router.push(AppRoute, exitRoute($.props)).pipe(Command.asNoop)))

export const ScenePageNoDeps = ScenePageDef.make({
  init: () => null,
  update: {
    ClickedExit: exit,
    PressedEscape: exit,
    RequestedScene: ($, { sceneId }) => {
      const returnTo = safeReturnTo($.props.returnTo)
      return $.run(
        Router.push(
          AppRoute,
          AppRoute.Scene({ params: { id: sceneId }, search: { ...($.props.projectId ? { project: $.props.projectId } : {}), ...(returnTo ? { returnTo } : {}) } }),
        ).pipe(Command.asNoop),
      )
    },
  },
  view: (h) => {
    const scene = h.queries.scene
    const project = h.queries.project
    // The scene draws once the project's settings are known, or known to be missing.
    const ready = AsyncResult.isSuccess(scene) && (!h.props.projectId || !AsyncResult.isInitial(project))
    const stage = h.div
      .key('stage')
      .attr('style', `width: ${STAGE_W}px; height: ${STAGE_H}px; position: relative; transform-origin: center center; background: rgb(0, 0, 0); overflow: hidden;`)
    return h.div.class('fixed inset-0 bg-[#050505] grid place-items-center overflow-hidden').children(
      h.button
        .attr('type', 'button')
        .on('click', ScenePageMessage.ClickedExit())
        .class(
          'fixed left-4 top-4 z-20 rounded-sm border border-white/15 bg-[#151515]/85 px-3 py-1.5 text-xs font-medium text-gray-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-md transition hover:bg-[#202020]/90 active:translate-y-px',
        )
        .attr('aria-label', 'Exit preview')
        .children('Exit Preview'),
      ready
        ? stage.onMount(
            RenderPreview({
              scene: scene.value,
              projectId: h.props.projectId,
              postProcessing: AsyncResult.isSuccess(project) ? project.value.postProcessing : undefined,
            }).pipe(Mount.map((sceneId) => ScenePageMessage.RequestedScene({ sceneId }))),
          )
        : stage,
    )
  },
  subscriptions: () => [HtmlSubscription.onDocument('keydown', ({ key }) => (key === 'Escape' ? ScenePageMessage.PressedEscape() : undefined))],
})

export const ScenePage = ScenePageNoDeps.pipe(Component.provide(Layer.mergeAll(GetScene.layer, GetProject.layer).pipe(Layer.provide(SceneApi.layer))))
