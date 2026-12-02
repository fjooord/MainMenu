/**
 * The one owner of the editor's state: the scene being edited, its project and
 * registry, the component property schemas, the selection, and whether the
 * scene has unsaved changes. Every editor component reads it through `reads`
 * and asks for a change by sending one of the `receives` messages. The old
 * zustand store (app/_engine/store/editor-store.ts), the scene loader hook and
 * the desktop menu hook end here.
 */
import { Command, Component, Subscription, UiSchema } from '@effect/ui'
import { Html, HtmlSubscription } from '@effect/ui/html'
import { Effect, Layer, Schema, Stream } from 'effect'
import { PostProcessingSettings, ProjectManifest, Registry, type SceneJson } from '@/types/scene'
import type { PropertySchema } from '@/types/property-schema'
import { MenuCommand } from './domain/agent'
import {
  childPath,
  insertLayer,
  LayerDoc,
  mergeIntoLayer,
  mergeIntoScene,
  moveLayer,
  Patch,
  removeLayer,
  SceneDoc,
  setLayerAsset,
  setLayerProperty,
  setSlotAsset,
} from './domain/scene-ops'
import { DesktopBridge } from './services/DesktopBridge'
import { EditorApi } from './services/EditorApi'

/** A component's `properties` export: plain data the editor shows as inspector fields. */
export const PropertySchemaDoc = Schema.declare(
  (value: unknown): value is PropertySchema => typeof value === 'object' && value !== null && 'sections' in value && Array.isArray(value.sections),
  { identifier: 'PropertySchemaDoc' },
)

export const EditorProviderProps = Schema.Struct({ projectId: Schema.NullOr(Schema.String), sceneId: Schema.String })

export const EditorProviderModel = Schema.Struct({
  /** Loading until the scene arrives; the error text when it failed. */
  status: Schema.Literals(['loading', 'ready', 'failed']),
  error: Schema.NullOr(Schema.String),
  scene: Schema.NullOr(SceneDoc),
  project: Schema.NullOr(ProjectManifest),
  registry: Schema.NullOr(Registry),
  componentSchemas: Schema.Record(Schema.String, Schema.NullOr(PropertySchemaDoc)),
  selectedPath: Schema.NullOr(Schema.String),
  dirty: Schema.Boolean,
  saving: Schema.Boolean,
})
export type EditorProviderModel = typeof EditorProviderModel.Type

export const EditorProviderMessage = UiSchema.TaggedEnum({
  // The load, the save and the desktop menu.
  SucceededLoadScene: { scene: SceneDoc, project: Schema.NullOr(ProjectManifest), registry: Schema.NullOr(Registry) },
  FailedLoadScene: { reason: Schema.String },
  CompletedLoadComponentSchema: { assetId: Schema.String, schema: Schema.NullOr(PropertySchemaDoc) },
  SucceededSaveScene: { scene: SceneDoc },
  FailedSaveScene: {},
  ReceivedMenuCommand: { command: MenuCommand },
  PressedSaveShortcut: {},
  ClickedLinkWithUnsavedChanges: { href: Schema.String },
  // What the editor's components send.
  PickedLayer: { path: Schema.String },
  ClearedSelection: {},
  EditedLayer: { path: Schema.String, patch: Patch },
  EditedLayerProperty: { path: Schema.String, key: Schema.String, value: Schema.Unknown },
  SwappedLayerAsset: { path: Schema.String, assetId: Schema.String },
  SwappedSlotAsset: { path: Schema.String, slotIndex: Schema.Number, assetId: Schema.String },
  AddedLayer: { parentPath: Schema.String, index: Schema.Number, layer: LayerDoc },
  DeletedLayer: { path: Schema.String },
  MovedLayer: { fromPath: Schema.String, toPath: Schema.String },
  EditedScene: { patch: Patch },
  EditedPostProcessing: { settings: PostProcessingSettings },
})
export type EditorProviderMessage = typeof EditorProviderMessage.Type

/** Loads the scene, its project and the renderer's registry. */
export class LoadScene extends Command.Service<LoadScene>()('scene-engine/editor/LoadScene', {
  args: { projectId: Schema.NullOr(Schema.String), sceneId: Schema.String },
  success: EditorProviderMessage,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* EditorApi
      return ({ projectId, sceneId }) =>
        api.loadScene(projectId, sceneId).pipe(
          Effect.match({
            onSuccess: ({ scene, project, registry }) => EditorProviderMessage.SucceededLoadScene({ scene, project, registry }),
            onFailure: (error) => EditorProviderMessage.FailedLoadScene({ reason: error.message }),
          }),
        )
    }),
  )
}

/** Loads one component module's property schema. */
export class LoadComponentSchema extends Command.Service<LoadComponentSchema>()('scene-engine/editor/LoadComponentSchema', {
  args: { assetId: Schema.String, modulePath: Schema.String },
  success: EditorProviderMessage,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* EditorApi
      return ({ assetId, modulePath }) =>
        api.loadComponentSchema(modulePath).pipe(Effect.map((schema) => EditorProviderMessage.CompletedLoadComponentSchema({ assetId, schema })))
    }),
  )
}

/** Writes the scene to its file. A failure shows an alert, as the old editor did. */
export class SaveScene extends Command.Service<SaveScene>()('scene-engine/editor/SaveScene', {
  args: { projectId: Schema.NullOr(Schema.String), sceneId: Schema.String, scene: SceneDoc },
  success: EditorProviderMessage,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* EditorApi
      return ({ projectId, sceneId, scene }) =>
        api.saveScene(projectId, sceneId, scene).pipe(
          Effect.as(EditorProviderMessage.SucceededSaveScene({ scene })),
          Effect.catch((error) =>
            Effect.sync(() => {
              window.alert(error.message)
              return EditorProviderMessage.FailedSaveScene()
            }),
          ),
        )
    }),
  )
}

/** Exports the project as a zip download. A failure shows an alert. */
export class ExportProject extends Command.Service<ExportProject>()('scene-engine/editor/ExportProject', {
  args: { projectId: Schema.NullOr(Schema.String) },
  success: Component.Noop,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* EditorApi
      return ({ projectId }) =>
        api.exportProject(projectId).pipe(
          Effect.catch((error) => Effect.sync(() => window.alert(error.message))),
          Effect.as(Component.noop),
        )
    }),
  )
}

/** Deploys the saved project after the user confirms. A failure shows an alert. */
export class DeployProject extends Command.Service<DeployProject>()('scene-engine/editor/DeployProject', {
  args: { projectId: Schema.NullOr(Schema.String) },
  success: Component.Noop,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* EditorApi
      return ({ projectId }) =>
        api.deployProject(projectId).pipe(
          Effect.catch((error) => Effect.sync(() => window.alert(error.message))),
          Effect.as(Component.noop),
        )
    }),
  )
}

/**
 * Writes the project's post-processing settings 400 ms after the last change:
 * a newer change cuts the wait. A failure is logged, as the old editor did.
 */
export class SavePostProcessing extends Command.Service<SavePostProcessing>()('scene-engine/editor/SavePostProcessing', {
  args: { projectId: Schema.String, settings: PostProcessingSettings },
  mode: 'switch',
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* EditorApi
      return ({ projectId, settings }) =>
        Effect.sleep('400 millis').pipe(
          Effect.andThen(api.savePostProcessing(projectId, settings)),
          Effect.catch((error) => Effect.sync(() => console.error('[GlobalSettingsSection] Failed to save post-processing settings:', error))),
        )
    }),
  )
}

/**
 * Leaves the editor for `href`. With unsaved changes it asks first: save and
 * leave, leave without saving, or stay.
 */
export class LeaveEditor extends Command.Service<LeaveEditor>()('scene-engine/editor/LeaveEditor', {
  args: { href: Schema.String, projectId: Schema.NullOr(Schema.String), sceneId: Schema.String, scene: Schema.NullOr(SceneDoc), dirty: Schema.Boolean },
  success: Component.Noop,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* EditorApi
      return ({ href, projectId, sceneId, scene, dirty }) =>
        Effect.gen(function* () {
          const go = Effect.sync(() => {
            window.location.href = href
          })
          if (!dirty) return yield* go
          if (window.confirm('Save scene changes before leaving?')) {
            if (!scene) return
            const saved = yield* api.saveScene(projectId, sceneId, scene).pipe(
              Effect.as(true),
              Effect.catch((error) => Effect.sync(() => window.alert(error.message)).pipe(Effect.as(false))),
            )
            if (saved) yield* go
            return
          }
          if (window.confirm('Leave without saving?')) yield* go
        }).pipe(Effect.as(Component.noop))
    }),
  )
}

const isComponentEntry = (entry: unknown): entry is { readonly type: 'component'; readonly path: string } =>
  typeof entry === 'object' && entry !== null && 'type' in entry && entry.type === 'component' && 'path' in entry && typeof entry.path === 'string'

/** The component asset ids the scene uses, each once, in tree order. */
const componentAssetIds = (scene: SceneJson): Array<string> => {
  const ids = new Set<string>()
  const walk = (layers: ReadonlyArray<SceneJson['objects'][number]> | undefined) => {
    if (!Array.isArray(layers)) return
    for (const layer of layers) {
      if (layer.type === 'component' && typeof layer.asset === 'string') ids.add(layer.asset)
      walk(layer.children)
    }
  }
  walk(scene.objects)
  return Array.from(ids)
}

const projectHref = (projectId: string | null) => (projectId ? `/projects/${encodeURIComponent(projectId)}` : '/')

const EditorProviderDef = Html.component({
  name: 'EditorProvider',
  props: EditorProviderProps,
  model: EditorProviderModel,
  message: EditorProviderMessage,
  shares: {
    value: ({ model, props }) => ({ ...model, projectId: props.projectId, sceneId: props.sceneId }),
    receives: [
      'PickedLayer',
      'ClearedSelection',
      'EditedLayer',
      'EditedLayerProperty',
      'SwappedLayerAsset',
      'SwappedSlotAsset',
      'AddedLayer',
      'DeletedLayer',
      'MovedLayer',
      'EditedScene',
      'EditedPostProcessing',
      'ClickedLinkWithUnsavedChanges',
    ],
  },
  // A reload loads the scene again from its file; unsaved edits are not kept in history.
  restore: false,
})

/** Saves the scene when it has unsaved changes and no save is running. */
const saveIfDirty = EditorProviderDef.update(($) =>
  $.model.dirty && $.model.scene && !$.model.saving
    ? $.evolve({ saving: true }).run(SaveScene.make({ projectId: $.props.projectId, sceneId: $.props.sceneId, scene: $.model.scene }))
    : $.model,
)

/** Applies a scene edit and marks the scene dirty. An edit before the scene loaded changes nothing. */
const editScene =
  (edit: (scene: SceneJson) => SceneJson) =>
  (model: EditorProviderModel): Partial<EditorProviderModel> =>
    model.scene ? { scene: edit(model.scene), dirty: true } : {}

export const EditorProviderNoDeps = EditorProviderDef.make({
  init: ($) =>
    $.set({
      status: 'loading',
      error: null,
      scene: null,
      project: null,
      registry: null,
      componentSchemas: {},
      selectedPath: null,
      dirty: false,
      saving: false,
    }).run(LoadScene.make({ projectId: $.props.projectId, sceneId: $.props.sceneId })),
  update: {
    SucceededLoadScene: ($, { scene, project, registry }) =>
      $.evolve({ status: 'ready', error: null, scene, project, registry, dirty: false }).run(
        ...componentAssetIds(scene).flatMap((assetId) => {
          const entry = registry?.[assetId]
          return isComponentEntry(entry) ? [LoadComponentSchema.make({ assetId, modulePath: entry.path })] : []
        }),
      ),
    FailedLoadScene: ($, { reason }) => $.evolve({ status: 'failed', error: reason }),
    CompletedLoadComponentSchema: ($, { assetId, schema }) => $.evolve({ componentSchemas: (schemas) => ({ ...schemas, [assetId]: schema }) }),
    // A save keeps edits made while it ran: the scene is clean only if it is still the one saved.
    SucceededSaveScene: ($, { scene }) => $.evolve({ saving: false, dirty: $.model.scene !== scene }),
    FailedSaveScene: ($) => $.evolve({ saving: false }),
    ReceivedMenuCommand: ($, { command }) => {
      const { projectId, sceneId } = $.props
      switch (command) {
        case 'save-scene':
          return saveIfDirty($, EditorProviderMessage.PressedSaveShortcut())
        case 'export-project':
          return $.run(ExportProject.make({ projectId }))
        case 'deploy-project':
          return $.run(DeployProject.make({ projectId }))
        case 'open-project':
          return $.run(LeaveEditor.make({ href: projectHref(projectId), projectId, sceneId, scene: $.model.scene, dirty: $.model.dirty }))
      }
    },
    PressedSaveShortcut: saveIfDirty,
    ClickedLinkWithUnsavedChanges: ($, { href }) =>
      $.run(LeaveEditor.make({ href, projectId: $.props.projectId, sceneId: $.props.sceneId, scene: $.model.scene, dirty: $.model.dirty })),
    PickedLayer: ($, { path }) => $.evolve({ selectedPath: path }),
    ClearedSelection: ($) => $.evolve({ selectedPath: null }),
    EditedLayer: ($, { path, patch }) => $.evolve(editScene((scene) => mergeIntoLayer(scene, path, patch))($.model)),
    EditedLayerProperty: ($, { path, key, value }) => $.evolve(editScene((scene) => setLayerProperty(scene, path, key, value))($.model)),
    SwappedLayerAsset: ($, { path, assetId }) => $.evolve(editScene((scene) => setLayerAsset(scene, path, assetId))($.model)),
    SwappedSlotAsset: ($, { path, slotIndex, assetId }) => $.evolve(editScene((scene) => setSlotAsset(scene, path, slotIndex, assetId))($.model)),
    AddedLayer: ($, { parentPath, index, layer }) =>
      $.model.scene ? $.evolve({ ...editScene((scene) => insertLayer(scene, parentPath, index, layer))($.model), selectedPath: childPath(parentPath, index) }) : $.model,
    DeletedLayer: ($, { path }) => $.evolve({ ...editScene((scene) => removeLayer(scene, path))($.model), selectedPath: null }),
    MovedLayer: ($, { fromPath, toPath }) => $.evolve(editScene((scene) => moveLayer(scene, fromPath, toPath))($.model)),
    EditedScene: ($, { patch }) => $.evolve(editScene((scene) => mergeIntoScene(scene, patch))($.model)),
    // The provider stays mounted, so a save still waiting when the Global tab closes is not cut.
    EditedPostProcessing: ($, { settings }) =>
      $.model.project === null
        ? $.model
        : $.evolve({ project: (project) => (project ? { ...project, postProcessing: settings } : project) }).run(
            ...($.props.projectId ? [SavePostProcessing.make({ projectId: $.props.projectId, settings })] : []),
          ),
  },
  subscriptions: () => [
    Subscription.make(
      'menu-commands',
      Stream.unwrap(
        Effect.map(Effect.service(DesktopBridge), (bridge) => bridge.commands.pipe(Stream.map((command) => EditorProviderMessage.ReceivedMenuCommand({ command })))),
      ),
    ),
    HtmlSubscription.onDocument(
      'keydown',
      (key) =>
        !key.defaultPrevented && key.key.toLowerCase() === 's' && (key.meta || key.ctrl) && !key.alt ? EditorProviderMessage.PressedSaveShortcut() : undefined,
      { preventDefault: true },
    ),
  ],
})

/** The Layers of the provider's Commands and Subscriptions. A headless owner takes no Layers itself: the page provides these. */
export const EditorProviderLayer = Layer.mergeAll(
      LoadScene.layer,
      LoadComponentSchema.layer,
      SaveScene.layer,
      ExportProject.layer,
      DeployProject.layer,
      SavePostProcessing.layer,
  LeaveEditor.layer,
).pipe(Layer.provideMerge(EditorApi.layer), Layer.provideMerge(DesktopBridge.layer))
