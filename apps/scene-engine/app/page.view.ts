// generated from app/page.tsx@181812241d7a678b51e4c63a2e96736489c30bf7626d7a29d3f0b63a4e866000
// Rules V-VIEW, V-ATTR, V-EVENT, V-CHILD and V-LIST. Do not edit: fix the rule instead.

import type { Html } from "@effect/ui/html"
import { discoverProjectsWithDiagnostics } from "@/lib/scenes"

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

export const DashboardPage = <M>(h: Html.H<M>, _props: Record<string, never> = {}) => {
  const { projects, diagnostics } = discoverProjectsWithDiagnostics()
  return (
    h.main.class("min-h-[100dvh] bg-[#111] px-6 py-7 text-gray-300").children(h.div.class("mx-auto max-w-5xl").children(h.header.class("mb-7 border-b border-[#2a2a2a] pb-5").children(h.h1.class("text-2xl font-semibold tracking-wide text-gray-100").children("Projects"), h.p.class("mt-1 text-sm text-gray-500").children("Open a project to work with scenes, assets, and helper tools.")), viewChild(diagnostics.length > 0 && (
          h.div.class("mb-4 border-y border-[#3a2f1f] py-3 text-xs text-amber-300").children(viewChild(diagnostics.map((item) => (
              h.p.key(String(`${item.code}-${item.projectId ?? item.message}`)).class("m-0 py-0.5").children(h.span.class("font-mono uppercase text-amber-500").children(viewChild(item.level)), " ", viewChild(item.message))
            ))))
        )), viewChild(projects.length === 0 ? (
          h.div.class("border-y border-[#242424] py-6 text-sm text-gray-500").children("No projects found.")
        ) : (
          h.div.class("divide-y divide-[#242424] border-y border-[#242424]").children(viewChild(projects.map((project) => (
              h.div.key(String(project.id)).class("grid gap-3 py-4 md:grid-cols-[1fr_auto] md:items-center").children(h.div.class("min-w-0").children(h.div.class("flex flex-wrap items-center gap-2").children(h.p.class("m-0 truncate text-sm font-medium text-gray-100").children(viewChild(project.name)), h.span.class("rounded-sm border border-[#2a6da3] px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wide text-[#8fc6f2]").children("Catalog")), h.p.class("mt-1 font-mono text-xs text-gray-600").children(viewChild(project.id), " / entry ", viewChild(project.entry))), h.div.class("flex flex-wrap items-center gap-2").children(h.a.attr("href", viewAttr(`/scenes/${encodeURIComponent(project.entry)}?project=${encodeURIComponent(project.id)}&returnTo=${encodeURIComponent('/')}`)).class("rounded-sm border border-[#333] bg-[#222] px-2.5 py-1 text-xs text-gray-200 no-underline hover:bg-[#2b2b2b] active:translate-y-px").children("Preview"), h.a.attr("href", viewAttr(`/projects/${encodeURIComponent(project.id)}`)).class("rounded-sm border border-[#2a6da3] bg-[#173247] px-2.5 py-1 text-xs text-[#cfe6ff] no-underline hover:bg-[#1d3d54] active:translate-y-px").children("Open")))
            ))))
        ))))
  )
}
