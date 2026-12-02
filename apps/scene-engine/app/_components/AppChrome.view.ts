// generated from app/_components/AppChrome.tsx@40fd37d1ae8faa1f5a43b0f8af5cc346f24df7d557d5c806e3607da9f5d3bebe
// Rules V-VIEW, V-ATTR, V-EVENT, V-CHILD and V-LIST. Do not edit: fix the rule instead.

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

interface NavItem {
  href: string
  label: string
  exact?: boolean
}

function isActive(pathname: string, item: NavItem) {
  if (item.exact) return pathname === item.href
  return pathname === item.href || pathname.startsWith(`${item.href}/`)
}

export const NavLink = <M>(h: Html.H<M>, { item, pathname }: { item: NavItem; pathname: string }) => {
  const active = isActive(pathname, item)
  return (
    h.a.class(viewAttr(active ? 'unity-nav-link active' : 'unity-nav-link')).attr("href", viewAttr(item.href)).children(viewChild(item.label))
  )
}
