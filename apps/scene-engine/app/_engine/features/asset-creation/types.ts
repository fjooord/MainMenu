import { Schema } from "effect"

export const AssetCreationRecord = Schema.Struct({
  id: Schema.mutableKey(Schema.String),
  projectId: Schema.mutableKey(Schema.String),
  name: Schema.mutableKey(Schema.String),
  sourceImage: Schema.mutableKey(Schema.String),
  componentHtml: Schema.mutableKey(Schema.String),
  componentCss: Schema.mutableKey(Schema.String),
  renderImage: Schema.mutableKey(Schema.NullOr(Schema.String)),
  promotedAssetId: Schema.mutableKey(Schema.NullOr(Schema.String)),
  createdAt: Schema.mutableKey(Schema.String),
  updatedAt: Schema.mutableKey(Schema.String)
})
export type AssetCreationRecord = typeof AssetCreationRecord.Type

export const AssetCreationSummary = Schema.Struct({
  id: Schema.mutableKey(Schema.String),
  name: Schema.mutableKey(Schema.String),
  sourceImage: Schema.mutableKey(Schema.String),
  renderImage: Schema.mutableKey(Schema.NullOr(Schema.String)),
  promotedAssetId: Schema.mutableKey(Schema.NullOr(Schema.String)),
  updatedAt: Schema.mutableKey(Schema.String)
})
export type AssetCreationSummary = typeof AssetCreationSummary.Type
