// generated from app/editor/_components/inputs/ClipSelect.tsx@6e32d86b30a7a011e0a540e670a819e83ded734967a708b28b49ef9e322d77f6
// Rules V-VIEW, V-ATTR, V-EVENT, V-CHILD and V-LIST. Do not edit: fix the rule instead.

import type { Html } from "@effect/ui/html"
import { CLIP_OPTIONS } from "@/lib/inspector-config"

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

interface Props<M> {
  value: string
  onChange: (v: string | undefined) => M
}

export const ClipSelect = <M>(h: Html.H<M>, { value, onChange }: Props<M>) => {
  return (
    h.select.value(viewAttr(value) ?? "").on("change", ({ value }) => onChange(value || undefined)).class("w-full bg-[#222] border border-[#333] text-gray-300 text-[11px] font-mono px-1 py-[3px] rounded-sm focus:border-[#4a8fc2] focus:outline-none").children(viewChild(CLIP_OPTIONS.map(({ value: v, label }) => (
        h.option.key(String(v)).attr("value", viewAria(v)).children(viewChild(label))
      ))))
  )
}
