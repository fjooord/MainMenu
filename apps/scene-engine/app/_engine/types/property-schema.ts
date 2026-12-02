import { Schema } from "effect"

export const PropertyType = Schema.Literals(["number", "string", "boolean", "color", "select", "blend", "fit", "clip", "anchor"])
export type PropertyType = typeof PropertyType.Type

export const SelectOption = Schema.Union([Schema.String, Schema.Struct({ value: Schema.mutableKey(Schema.String), label: Schema.mutableKey(Schema.String) })])
export type SelectOption = typeof SelectOption.Type

export const NumberPropertyDef = Schema.Struct({
  type: Schema.mutableKey(Schema.Literal("number")),
  label: Schema.mutableKey(Schema.String),
  description: Schema.mutableKey(Schema.optionalKey(Schema.String)),
  default: Schema.mutableKey(Schema.optionalKey(Schema.Number)),
  min: Schema.mutableKey(Schema.optionalKey(Schema.Number)),
  max: Schema.mutableKey(Schema.optionalKey(Schema.Number)),
  step: Schema.mutableKey(Schema.optionalKey(Schema.Number))
})
export type NumberPropertyDef = typeof NumberPropertyDef.Type

export const StringPropertyDef = Schema.Struct({
  type: Schema.mutableKey(Schema.Literal("string")),
  label: Schema.mutableKey(Schema.String),
  description: Schema.mutableKey(Schema.optionalKey(Schema.String)),
  default: Schema.mutableKey(Schema.optionalKey(Schema.String))
})
export type StringPropertyDef = typeof StringPropertyDef.Type

export const BooleanPropertyDef = Schema.Struct({
  type: Schema.mutableKey(Schema.Literal("boolean")),
  label: Schema.mutableKey(Schema.String),
  description: Schema.mutableKey(Schema.optionalKey(Schema.String)),
  default: Schema.mutableKey(Schema.optionalKey(Schema.Boolean))
})
export type BooleanPropertyDef = typeof BooleanPropertyDef.Type

export const ColorPropertyDef = Schema.Struct({
  type: Schema.mutableKey(Schema.Literal("color")),
  label: Schema.mutableKey(Schema.String),
  description: Schema.mutableKey(Schema.optionalKey(Schema.String)),
  default: Schema.mutableKey(Schema.optionalKey(Schema.String))
})
export type ColorPropertyDef = typeof ColorPropertyDef.Type

export const SelectPropertyDef = Schema.Struct({
  type: Schema.mutableKey(Schema.Literal("select")),
  label: Schema.mutableKey(Schema.String),
  description: Schema.mutableKey(Schema.optionalKey(Schema.String)),
  default: Schema.mutableKey(Schema.optionalKey(Schema.String)),
  options: Schema.mutableKey(Schema.mutable(Schema.Array(SelectOption)))
})
export type SelectPropertyDef = typeof SelectPropertyDef.Type

export const BlendPropertyDef = Schema.Struct({
  type: Schema.mutableKey(Schema.Literal("blend")),
  label: Schema.mutableKey(Schema.String),
  description: Schema.mutableKey(Schema.optionalKey(Schema.String)),
  default: Schema.mutableKey(Schema.optionalKey(Schema.String))
})
export type BlendPropertyDef = typeof BlendPropertyDef.Type

export const FitPropertyDef = Schema.Struct({
  type: Schema.mutableKey(Schema.Literal("fit")),
  label: Schema.mutableKey(Schema.String),
  description: Schema.mutableKey(Schema.optionalKey(Schema.String)),
  default: Schema.mutableKey(Schema.optionalKey(Schema.String))
})
export type FitPropertyDef = typeof FitPropertyDef.Type

export const ClipPropertyDef = Schema.Struct({
  type: Schema.mutableKey(Schema.Literal("clip")),
  label: Schema.mutableKey(Schema.String),
  description: Schema.mutableKey(Schema.optionalKey(Schema.String)),
  default: Schema.mutableKey(Schema.optionalKey(Schema.String))
})
export type ClipPropertyDef = typeof ClipPropertyDef.Type

export const AnchorPropertyDef = Schema.Struct({
  type: Schema.mutableKey(Schema.Literal("anchor")),
  label: Schema.mutableKey(Schema.String),
  description: Schema.mutableKey(Schema.optionalKey(Schema.String)),
  default: Schema.mutableKey(Schema.optionalKey(Schema.String))
})
export type AnchorPropertyDef = typeof AnchorPropertyDef.Type

export const PropertyDef = Schema.Union([NumberPropertyDef, StringPropertyDef, BooleanPropertyDef, ColorPropertyDef, SelectPropertyDef, BlendPropertyDef, FitPropertyDef, ClipPropertyDef, AnchorPropertyDef])
export type PropertyDef = typeof PropertyDef.Type

// TODO(port:S-STRUCT) Section stays a TypeScript type: it refers to itself, and a recursive Schema needs Schema.suspend.
export interface Section {
  id: string
  label: string
  description?: string
  collapsible?: boolean
  defaultOpen?: boolean
  properties?: Record<string, PropertyDef>
  sections?: Section[]
}

// TODO(port:S-STRUCT) PropertySchema stays a TypeScript type: it uses Section, which stays a TypeScript type.
export interface PropertySchema {
  sections: Section[]
}
