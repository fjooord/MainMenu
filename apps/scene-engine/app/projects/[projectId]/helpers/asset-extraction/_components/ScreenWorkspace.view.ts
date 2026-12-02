// generated from app/projects/[projectId]/helpers/asset-extraction/_components/ScreenWorkspace.tsx@ecf8fc90a7551fe82b0e8a53fa5bccea6baf22c705f5af65c8d6a7f73d4ac856
// Rules V-VIEW, V-ATTR, V-EVENT, V-CHILD and V-LIST. Do not edit: fix the rule instead.

import type { Html } from "@effect/ui/html"
import type { ExtractionNode } from "@/features/asset-extraction/types"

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

interface ViewerImage {
  src: string
  label: string
  detail: string
  promptLabel?: string
  prompt?: string
}

function nodeImageUrl(projectId: string, screenId: string, nodeId: string, version?: string) {
  const base = `/api/projects/${projectId}/helpers/asset-extraction/screens/${screenId}/nodes/${nodeId}/image`
  return version ? `${base}?v=${encodeURIComponent(version)}` : base
}

export const NodeCard = <M>(h: Html.H<M>, {
  node,
  projectId,
  screenId,
  selected,
  onSelect,
  onImageOpen,
}: {
  node: ExtractionNode
  projectId: string
  screenId: string
  selected: boolean
  onSelect: (nodeId: string) => M
  onImageOpen: (node: ExtractionNode) => M
}) => {
  return (
    h.div.class(`node-card ${selected ? 'selected' : ''}`).children(h.button.class("node-image-trigger").attr("type", "button").on("click", () => onImageOpen(node)).attr("aria-label", viewAria(`Open ${node.label} image`) as Html.Attributes["aria-label"]).children(h.img.class("node-image").attr("src", viewAttr(nodeImageUrl(projectId, screenId, node.id, node.updatedAt))).attr("alt", viewAttr(node.label)).attr("loading", "lazy").attr("decoding", "async")), h.button.class("node-body node-body-trigger").attr("type", "button").on("click", () => onSelect(node.id)).children(h.div.class("node-title-row").children(h.div.children(h.h3.class("node-title").children(viewChild(node.label)), h.p.class("node-detail").children(viewChild(node.kind), " · depth ", viewChild(node.depth))), StatusPill(h, { node: node })), viewChild(node.instruction ? h.p.class("node-detail").children(viewChild(node.instruction)) : null)))
  )
}

export const ImageViewerModal = <M>(h: Html.H<M>, {
  image,
  onClose,
}: {
  image: ViewerImage
  onClose: () => M
}) => {
  return (
    h.div.class("image-modal").attr("role", "dialog").attr("aria-modal", "true").attr("aria-label", viewAria(image.label) as Html.Attributes["aria-label"]).children(h.button.class("image-modal-backdrop").attr("type", "button").attr("aria-label", "Close image").on("click", onClose), h.div.class("image-modal-panel").children(h.div.class("image-modal-header").children(h.div.children(h.h2.class("surface-title").children(viewChild(image.label)), h.p.class("surface-note").children(viewChild(image.detail))), h.button.class("button subtle").attr("type", "button").on("click", onClose).children("Close")), h.div.class("image-modal-frame").children(h.img.attr("src", viewAttr(image.src)).attr("alt", viewAttr(image.label)).attr("decoding", "async")), viewChild(image.prompt ? (
          h.div.class("image-modal-prompt").children(h.label.class("label").attr("for", "image-modal-run-prompt").children(viewChild(image.promptLabel ?? 'Run prompt')), h.textarea.attr("id", "image-modal-run-prompt").class("textarea prompt-textarea prompt-run-textarea").value(viewAttr(image.prompt) ?? "").attr("readonly", ""))
        ) : null)))
  )
}

export const StatusPill = <M>(h: Html.H<M>, { node }: { node: ExtractionNode }) => {
  if (node.status === 'final') {
    return h.span.class("pill green").children("final")
  }
  if (node.status === 'generated') {
    return h.span.class("pill green").children("generated")
  }
  if (node.status === 'failed') {
    return h.span.class("pill red").children("failed")
  }
  if (node.status === 'pending_model') {
    return h.span.class("pill accent").children("pending image")
  }
  return h.span.class("pill").children("active")
}
