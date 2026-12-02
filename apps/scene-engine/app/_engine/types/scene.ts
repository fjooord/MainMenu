import { Schema } from "effect"

export const StageDef = Schema.Struct({
  width: Schema.mutableKey(Schema.Number),
  height: Schema.mutableKey(Schema.Number)
})
export type StageDef = typeof StageDef.Type

export const Anchor = Schema.Literals(["top-left", "top", "top-right", "left", "center", "right", "bottom-left", "bottom", "bottom-right"])
export type Anchor = typeof Anchor.Type

export const TransformX = Schema.Union([Schema.Number, Schema.Literal("left"), Schema.Literal("center"), Schema.Literal("right")])
export type TransformX = typeof TransformX.Type
export const TransformY = Schema.Union([Schema.Number, Schema.Literal("top"), Schema.Literal("center"), Schema.Literal("middle"), Schema.Literal("bottom")])
export type TransformY = typeof TransformY.Type

export const TransformExplicit = Schema.Struct({
  x: Schema.mutableKey(TransformX),
  y: Schema.mutableKey(TransformY),
  width: Schema.mutableKey(Schema.Union([Schema.Number, Schema.Literal("auto")])),
  height: Schema.mutableKey(Schema.Union([Schema.Number, Schema.Literal("auto")])),
  rotation: Schema.mutableKey(Schema.optionalKey(Schema.Number)),
  scale: Schema.mutableKey(Schema.optionalKey(Schema.Number)),
  anchor: Schema.mutableKey(Schema.optionalKey(Anchor)),
  mode: Schema.mutableKey(Schema.optionalKey(Schema.Undefined))
})
export type TransformExplicit = typeof TransformExplicit.Type

export const TransformFill = Schema.Struct({
  mode: Schema.mutableKey(Schema.Literal("fill")),
  rotation: Schema.mutableKey(Schema.optionalKey(Schema.Number)),
  scale: Schema.mutableKey(Schema.optionalKey(Schema.Number))
})
export type TransformFill = typeof TransformFill.Type

export const Transform = Schema.Union([TransformExplicit, TransformFill])
export type Transform = typeof Transform.Type

export const BlendMode = Schema.Literals(["normal", "multiply", "screen", "overlay", "darken", "lighten", "color-dodge", "color-burn", "hard-light", "soft-light", "difference", "exclusion", "hue", "saturation", "color", "luminosity"])
export type BlendMode = typeof BlendMode.Type

export const FitMode = Schema.Literals(["cover", "contain", "fill", "none", "scale-down"])
export type FitMode = typeof FitMode.Type

export const Appearance = Schema.Struct({
  opacity: Schema.mutableKey(Schema.optionalKey(Schema.Number)),
  blend: Schema.mutableKey(Schema.optionalKey(BlendMode)),
  hue: Schema.mutableKey(Schema.optionalKey(Schema.Number)),
  saturation: Schema.mutableKey(Schema.optionalKey(Schema.Number)),
  fit: Schema.mutableKey(Schema.optionalKey(FitMode))
})
export type Appearance = typeof Appearance.Type

export const MediaProperties = Schema.Struct({
  repeat_x: Schema.mutableKey(Schema.optionalKey(Schema.Number)),
  repeat_y: Schema.mutableKey(Schema.optionalKey(Schema.Number)),
  position_x: Schema.mutableKey(Schema.optionalKey(Schema.Number)),
  position_y: Schema.mutableKey(Schema.optionalKey(Schema.Number)),
  scale: Schema.mutableKey(Schema.optionalKey(Schema.Number)),
  rotation: Schema.mutableKey(Schema.optionalKey(Schema.Number)),
  speed: Schema.mutableKey(Schema.optionalKey(Schema.Number))
})
export type MediaProperties = typeof MediaProperties.Type

export const SlotType = Schema.Literal("video-fill")
export type SlotType = typeof SlotType.Type

export const VideoFillSlot = Schema.Struct({
  id: Schema.mutableKey(Schema.String),
  type: Schema.mutableKey(Schema.Literal("video-fill")),
  asset: Schema.mutableKey(Schema.String),
  appearance: Schema.mutableKey(Schema.optionalKey(Appearance)),
  properties: Schema.mutableKey(Schema.optionalKey(MediaProperties))
})
export type VideoFillSlot = typeof VideoFillSlot.Type

export const Slot = VideoFillSlot
export type Slot = typeof Slot.Type

export const EventTrigger = Schema.Literals(["click", "hover", "load"])
export type EventTrigger = typeof EventTrigger.Type
export const EventAction = Schema.Literals(["navigate", "play-audio", "autoplay"])
export type EventAction = typeof EventAction.Type

export const EventBinding = Schema.Struct({
  trigger: Schema.mutableKey(EventTrigger),
  action: Schema.mutableKey(EventAction),
  target: Schema.mutableKey(Schema.optionalKey(Schema.String)),
  properties: Schema.mutableKey(Schema.optionalKey(Schema.Record(Schema.String, Schema.mutableKey(Schema.Unknown))))
})
export type EventBinding = typeof EventBinding.Type

export const SceneObjectType = Schema.Literals(["video", "image", "audio", "glyph-group", "text", "effect", "component", "group"])
export type SceneObjectType = typeof SceneObjectType.Type

// TODO(port:S-STRUCT) SceneObject stays a TypeScript type: it refers to itself, and a recursive Schema needs Schema.suspend.
export interface SceneObject {
  id: string
  name?: string
  type: SceneObjectType
  asset?: string
  visible?: boolean
  locked?: boolean
  transform: Transform
  appearance?: Appearance
  properties?: Record<string, unknown>
  slots?: Slot[]
  events?: EventBinding[]
  children?: SceneObject[]
}

// TODO(port:S-STRUCT) SceneJson stays a TypeScript type: it uses SceneObject, which stays a TypeScript type.
export interface SceneJson {
  id: string
  name: string
  stage: StageDef
  appearance?: Appearance
  objects: SceneObject[]
}

export const AssetType = Schema.Literals(["audio", "image", "video", "glyph", "font"])
export type AssetType = typeof AssetType.Type
export const ModuleType = Schema.Literals(["effect", "component"])
export type ModuleType = typeof ModuleType.Type
export const AssetScope = Schema.Literal("project")
export type AssetScope = typeof AssetScope.Type

export const AssetContainer = Schema.Struct({
  type: Schema.mutableKey(AssetType),
  file: Schema.mutableKey(Schema.String),
  label: Schema.mutableKey(Schema.optionalKey(Schema.String)),
  scope: Schema.mutableKey(Schema.optionalKey(AssetScope)),
  projectIds: Schema.mutableKey(Schema.optionalKey(Schema.mutable(Schema.Array(Schema.String)))),
  tags: Schema.mutableKey(Schema.optionalKey(Schema.mutable(Schema.Array(Schema.String)))),
  createdAt: Schema.mutableKey(Schema.optionalKey(Schema.String)),
  updatedAt: Schema.mutableKey(Schema.optionalKey(Schema.String)),
  family: Schema.mutableKey(Schema.optionalKey(Schema.String)),
  weight: Schema.mutableKey(Schema.optionalKey(Schema.Number)),
  style: Schema.mutableKey(Schema.optionalKey(Schema.String))
})
export type AssetContainer = typeof AssetContainer.Type

export const AssetUsageLocation = Schema.Struct({
  projectId: Schema.mutableKey(Schema.String),
  sceneId: Schema.mutableKey(Schema.String),
  objectId: Schema.mutableKey(Schema.optionalKey(Schema.String)),
  slotId: Schema.mutableKey(Schema.optionalKey(Schema.String)),
  property: Schema.mutableKey(Schema.optionalKey(Schema.String))
})
export type AssetUsageLocation = typeof AssetUsageLocation.Type

export const AssetLibraryRecord = Schema.Struct({
  ...AssetContainer.fields,
  id: Schema.mutableKey(Schema.String),
  label: Schema.mutableKey(Schema.String),
  usageCount: Schema.mutableKey(Schema.optionalKey(Schema.Number)),
  usage: Schema.mutableKey(Schema.optionalKey(Schema.mutable(Schema.Array(AssetUsageLocation))))
})
export type AssetLibraryRecord = typeof AssetLibraryRecord.Type

export const ManifestNumberProperty = Schema.Struct({
  type: Schema.mutableKey(Schema.Literal("number")),
  default: Schema.mutableKey(Schema.optionalKey(Schema.Number)),
  min: Schema.mutableKey(Schema.optionalKey(Schema.Number)),
  max: Schema.mutableKey(Schema.optionalKey(Schema.Number)),
  step: Schema.mutableKey(Schema.optionalKey(Schema.Number)),
  description: Schema.mutableKey(Schema.optionalKey(Schema.String))
})
export type ManifestNumberProperty = typeof ManifestNumberProperty.Type

export const ManifestStringProperty = Schema.Struct({
  type: Schema.mutableKey(Schema.Literal("string")),
  default: Schema.mutableKey(Schema.optionalKey(Schema.String)),
  assetType: Schema.mutableKey(Schema.optionalKey(AssetType)),
  description: Schema.mutableKey(Schema.optionalKey(Schema.String))
})
export type ManifestStringProperty = typeof ManifestStringProperty.Type

export const ManifestColorProperty = Schema.Struct({
  type: Schema.mutableKey(Schema.Literal("color")),
  default: Schema.mutableKey(Schema.optionalKey(Schema.String)),
  description: Schema.mutableKey(Schema.optionalKey(Schema.String))
})
export type ManifestColorProperty = typeof ManifestColorProperty.Type

export const ManifestBooleanProperty = Schema.Struct({
  type: Schema.mutableKey(Schema.Literal("boolean")),
  default: Schema.mutableKey(Schema.optionalKey(Schema.Boolean)),
  description: Schema.mutableKey(Schema.optionalKey(Schema.String))
})
export type ManifestBooleanProperty = typeof ManifestBooleanProperty.Type

export const ManifestEnumProperty = Schema.Struct({
  type: Schema.mutableKey(Schema.Literal("enum")),
  default: Schema.mutableKey(Schema.optionalKey(Schema.String)),
  options: Schema.mutableKey(Schema.mutable(Schema.Array(Schema.String))),
  description: Schema.mutableKey(Schema.optionalKey(Schema.String))
})
export type ManifestEnumProperty = typeof ManifestEnumProperty.Type

export const ManifestProperty = Schema.Union([ManifestNumberProperty, ManifestStringProperty, ManifestColorProperty, ManifestBooleanProperty, ManifestEnumProperty])
export type ManifestProperty = typeof ManifestProperty.Type

export const Manifest = Schema.Struct({
  name: Schema.mutableKey(Schema.String),
  type: Schema.mutableKey(ModuleType),
  sizing: Schema.mutableKey(Schema.optionalKey(Schema.Literals(["fill", "explicit"]))),
  aspectRatio: Schema.mutableKey(Schema.optionalKey(Schema.Number)),
  dependencies: Schema.mutableKey(Schema.optionalKey(Schema.Struct({ modules: Schema.mutableKey(Schema.optionalKey(Schema.mutable(Schema.Array(Schema.String)))), assets: Schema.mutableKey(Schema.optionalKey(Schema.mutable(Schema.Array(Schema.String)))), publicFiles: Schema.mutableKey(Schema.optionalKey(Schema.mutable(Schema.Array(Schema.String)))), fonts: Schema.mutableKey(Schema.optionalKey(Schema.mutable(Schema.Array(Schema.String)))) }))),
  properties: Schema.mutableKey(Schema.Record(Schema.String, Schema.mutableKey(ManifestProperty)))
})
export type Manifest = typeof Manifest.Type

export const ModuleEntry = Schema.Struct({
  type: Schema.mutableKey(ModuleType),
  path: Schema.mutableKey(Schema.String),
  manifest: Schema.mutableKey(Schema.optionalKey(Manifest))
})
export type ModuleEntry = typeof ModuleEntry.Type

export const Registry = Schema.Record(Schema.String, Schema.mutableKey(Schema.Union([AssetContainer, ModuleEntry])))
export type Registry = typeof Registry.Type

export const ProjectSceneRef = Schema.Struct({
  id: Schema.mutableKey(Schema.String),
  name: Schema.mutableKey(Schema.optionalKey(Schema.String)),
  active: Schema.mutableKey(Schema.optionalKey(Schema.Boolean)),
  export: Schema.mutableKey(Schema.optionalKey(Schema.Boolean))
})
export type ProjectSceneRef = typeof ProjectSceneRef.Type

export const ProjectWebSettings = Schema.Struct({
  title: Schema.mutableKey(Schema.optionalKey(Schema.String)),
  favicon: Schema.mutableKey(Schema.optionalKey(Schema.String))
})
export type ProjectWebSettings = typeof ProjectWebSettings.Type

export const PostEffectBlend = Schema.Literals(["screen", "overlay", "soft-light", "multiply", "normal"])
export type PostEffectBlend = typeof PostEffectBlend.Type

export const GrainSettings = Schema.Struct({
  enabled: Schema.mutableKey(Schema.Boolean),
  opacity: Schema.mutableKey(Schema.Number),
  frequency: Schema.mutableKey(Schema.Number),
  contrast: Schema.mutableKey(Schema.Number),
  blend: Schema.mutableKey(PostEffectBlend)
})
export type GrainSettings = typeof GrainSettings.Type

export const VignetteSettings = Schema.Struct({
  enabled: Schema.mutableKey(Schema.Boolean),
  intensity: Schema.mutableKey(Schema.Number),
  size: Schema.mutableKey(Schema.Number),
  color: Schema.mutableKey(Schema.String)
})
export type VignetteSettings = typeof VignetteSettings.Type

export const PostProcessingSettings = Schema.Struct({
  enabled: Schema.mutableKey(Schema.Boolean),
  grain: Schema.mutableKey(GrainSettings),
  vignette: Schema.mutableKey(VignetteSettings)
})
export type PostProcessingSettings = typeof PostProcessingSettings.Type

export const ProjectManifest = Schema.Struct({
  id: Schema.mutableKey(Schema.String),
  name: Schema.mutableKey(Schema.String),
  entry: Schema.mutableKey(Schema.String),
  scenes: Schema.mutableKey(Schema.mutable(Schema.Array(ProjectSceneRef))),
  stage: Schema.mutableKey(StageDef),
  web: Schema.mutableKey(Schema.optionalKey(ProjectWebSettings)),
  postProcessing: Schema.mutableKey(Schema.optionalKey(PostProcessingSettings))
})
export type ProjectManifest = typeof ProjectManifest.Type

export const ExportGraphSummary = Schema.Struct({
  projectId: Schema.mutableKey(Schema.String),
  activeSceneIds: Schema.mutableKey(Schema.mutable(Schema.Array(Schema.String))),
  assetIds: Schema.mutableKey(Schema.mutable(Schema.Array(Schema.String))),
  moduleIds: Schema.mutableKey(Schema.mutable(Schema.Array(Schema.String))),
  fontIds: Schema.mutableKey(Schema.mutable(Schema.Array(Schema.String))),
  publicFiles: Schema.mutableKey(Schema.mutable(Schema.Array(Schema.String))),
  warnings: Schema.mutableKey(Schema.mutable(Schema.Array(Schema.String)))
})
export type ExportGraphSummary = typeof ExportGraphSummary.Type
