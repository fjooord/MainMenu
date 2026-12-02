// generated from app/editor/_components/MainMenuConfigEditor.tsx@da1b58dc930b0815e51c2f5947cc069a000140ad52a78f26f0b07c0ac837ff69
// Rules V-VIEW, V-ATTR, V-EVENT, V-CHILD and V-LIST. Do not edit: fix the rule instead.

import type { View } from "@effect/ui"
import type { Html } from "@effect/ui/html"

// A React child as an Effect UI child: a number is text, a boolean renders nothing, and nested lists are flattened.
type ViewFlat<T> = T extends ReadonlyArray<infer U> ? ViewFlat<U> : T
type ViewChild<T> = T extends number ? string : T extends boolean ? undefined : T extends ReadonlyArray<infer U> ? Array<ViewFlat<ViewChild<U>>> : T
const viewChild = <T>(value: T): ViewChild<T> =>
  (Array.isArray(value)
    ? value.flat(Infinity).map(viewChild)
    : typeof value === "number"
    ? String(value)
    : typeof value === "boolean"
    ? undefined
    : value) as ViewChild<T>

// A React attribute value: null, undefined and booleans leave the attribute out.
const viewAttr = (value: unknown): string | undefined =>
  value === null || value === undefined || typeof value === "boolean" ? undefined : String(value)

// A React aria-, data- or booleanish value: booleans render as "true" and "false".
const viewAria = (value: unknown): string | undefined => (value === null || value === undefined ? undefined : String(value))

const INPUT_CLASS = 'w-full bg-[#222] border border-[#333] text-gray-300 text-[11px] font-mono px-1 py-[3px] rounded-sm focus:border-[#4a8fc2] focus:outline-none'

const BUTTON_CLASS = 'bg-[#222] text-gray-300 border border-[#333] px-2 py-1 rounded-sm text-[11px] cursor-pointer hover:bg-[#2a2a2a] active:translate-y-px disabled:opacity-40 disabled:cursor-not-allowed'

function hexForInput(value: string | undefined): string {
  const raw = String(value ?? '').trim()
  if (/^#[0-9a-fA-F]{6}$/.test(raw)) return raw
  if (/^#[0-9a-fA-F]{3}$/.test(raw)) {
    return `#${raw[1]}${raw[1]}${raw[2]}${raw[2]}${raw[3]}${raw[3]}`
  }
  return '#4e5f6c'
}

export const SmallButton = <M>(h: Html.H<M>, {
  children,
  onClick,
  disabled,
  title,
}: {
  children: View.Input<M>
  onClick: () => M
  disabled?: boolean
  title?: string
}) => {
  return (
    h.button.attr("type", "button").on("click", onClick).disabled(Boolean(disabled)).attr("title", viewAttr(title)).class(viewAttr(BUTTON_CLASS)).children(viewChild(children))
  )
}

export const TextInput = <M>(h: Html.H<M>, {
  value,
  onChange,
  placeholder,
}: {
  value: string
  onChange: (value: string) => M
  placeholder?: string
}) => {
  return (
    h.input.attr("type", "text").value(viewAttr(value) ?? "").attr("placeholder", viewAttr(placeholder)).on("input", ({ value }) => onChange(value)).class(viewAttr(INPUT_CLASS))
  )
}

export const SelectInput = <M>(h: Html.H<M>, {
  value,
  onChange,
  children,
}: {
  value: string
  onChange: (value: string) => M
  children: View.Input<M>
}) => {
  return (
    h.select.value(viewAttr(value) ?? "").on("change", ({ value }) => onChange(value)).class(viewAttr(INPUT_CLASS)).children(viewChild(children))
  )
}

export const AudioAssetSelect = <M>(h: Html.H<M>, {
  value,
  options,
  onChange,
}: {
  value: string
  options: string[]
  onChange: (value: string) => M
}) => {
  const normalizedOptions = value && !options.includes(value) ? [value, ...options] : options
  return (
    SelectInput(h, { value: value, onChange: onChange, children: [h.option.attr("value", "").children("None"), viewChild(normalizedOptions.map((id) => (
        h.option.key(String(id)).attr("value", viewAria(id)).children(viewChild(id))
      )))].flat() })
  )
}

export const ColorInput = <M>(h: Html.H<M>, {
  value,
  onChange,
}: {
  value: string
  onChange: (value: string) => M
}) => {
  return (
    h.div.class("flex items-center gap-1.5 min-w-0").children(h.input.attr("type", "color").value(viewAttr(hexForInput(value)) ?? "").on("input", ({ value }) => onChange(value)).class("h-6 w-8 shrink-0 bg-transparent border border-[#333] rounded-sm cursor-pointer"), h.input.attr("type", "text").value(viewAttr(value) ?? "").on("input", ({ value }) => onChange(value)).class(viewAttr(INPUT_CLASS)))
  )
}
