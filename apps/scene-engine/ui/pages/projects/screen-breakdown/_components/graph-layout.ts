/**
 * The decomposition tree's layout: each node's place (leaves stacked in rows,
 * depth in columns) and a curved edge from each parent to its target and
 * residual children. Pure, so the view computes it per render.
 */
import type { ExtractionNode, ExtractionSplit } from '@/features/asset-extraction/types'

export const GRAPH_NODE_WIDTH = 272
export const GRAPH_NODE_HEIGHT = 226
const GRAPH_COLUMN_GAP = 172
const GRAPH_ROW_GAP = 64
const GRAPH_PADDING = 36

export interface GraphLayoutNode {
  readonly node: ExtractionNode
  readonly x: number
  readonly y: number
}

export interface GraphLayoutEdge {
  readonly id: string
  readonly kind: 'target' | 'residual'
  readonly path: string
  readonly labelX: number
  readonly labelY: number
}

export interface GraphLayout {
  readonly nodes: ReadonlyArray<GraphLayoutNode>
  readonly edges: ReadonlyArray<GraphLayoutEdge>
  readonly width: number
  readonly height: number
}

/** The splits of each parent node, in the workspace's order. */
export const splitsByParent = (splits: ReadonlyArray<ExtractionSplit>): ReadonlyMap<string, ReadonlyArray<ExtractionSplit>> => {
  const grouped = new Map<string, Array<ExtractionSplit>>()
  for (const split of splits) {
    const current = grouped.get(split.parentNodeId) ?? []
    current.push(split)
    grouped.set(split.parentNodeId, current)
  }
  return grouped
}

export const buildGraphLayout = ({
  rootNodeId,
  nodesById,
  splitsByParent,
}: {
  readonly rootNodeId: string
  readonly nodesById: ReadonlyMap<string, ExtractionNode>
  readonly splitsByParent: ReadonlyMap<string, ReadonlyArray<ExtractionSplit>>
}): GraphLayout => {
  if (!nodesById.has(rootNodeId)) return { nodes: [], edges: [], width: 640, height: 420 }

  const leafCounts = new Map<string, number>()
  const measured = new Set<string>()

  const getChildren = (nodeId: string) => {
    const split = splitsByParent.get(nodeId)?.[0]
    if (!split) return []
    return [
      { nodeId: split.targetNodeId, splitId: split.id, kind: 'target' as const },
      { nodeId: split.residualNodeId, splitId: split.id, kind: 'residual' as const },
    ]
  }

  const measure = (nodeId: string): number => {
    if (measured.has(nodeId)) return 1
    measured.add(nodeId)
    const childCount = getChildren(nodeId).reduce((total, child) => (nodesById.has(child.nodeId) ? total + measure(child.nodeId) : total), 0)
    const count = Math.max(1, childCount)
    leafCounts.set(nodeId, count)
    return count
  }

  const totalLeaves = measure(rootNodeId)
  const graphNodes: Array<GraphLayoutNode> = []
  const nodePositions = new Map<string, { x: number; y: number }>()
  const placing = new Set<string>()
  let maxDepth = 0

  const place = (nodeId: string, depth: number, leafStart: number) => {
    const node = nodesById.get(nodeId)
    if (!node || placing.has(nodeId)) return
    placing.add(nodeId)
    const leafCount = leafCounts.get(nodeId) ?? 1
    const x = GRAPH_PADDING + depth * (GRAPH_NODE_WIDTH + GRAPH_COLUMN_GAP)
    const y =
      GRAPH_PADDING + leafStart * (GRAPH_NODE_HEIGHT + GRAPH_ROW_GAP) + ((leafCount - 1) * (GRAPH_NODE_HEIGHT + GRAPH_ROW_GAP)) / 2
    graphNodes.push({ node, x, y })
    nodePositions.set(nodeId, { x, y })
    maxDepth = Math.max(maxDepth, depth)
    let childLeafStart = leafStart
    for (const child of getChildren(nodeId)) {
      if (!nodesById.has(child.nodeId)) continue
      place(child.nodeId, depth + 1, childLeafStart)
      childLeafStart += leafCounts.get(child.nodeId) ?? 1
    }
    placing.delete(nodeId)
  }

  place(rootNodeId, 0, 0)

  const graphEdges: Array<GraphLayoutEdge> = []
  for (const parent of graphNodes) {
    for (const child of getChildren(parent.node.id)) {
      const childPosition = nodePositions.get(child.nodeId)
      if (!childPosition) continue
      const fromX = parent.x + GRAPH_NODE_WIDTH
      const fromY = parent.y + GRAPH_NODE_HEIGHT / 2
      const toX = childPosition.x
      const toY = childPosition.y + GRAPH_NODE_HEIGHT / 2
      const curve = Math.max(72, (toX - fromX) * 0.46)
      graphEdges.push({
        id: `${child.splitId}-${child.kind}`,
        kind: child.kind,
        path: `M ${fromX} ${fromY} C ${fromX + curve} ${fromY}, ${toX - curve} ${toY}, ${toX} ${toY}`,
        labelX: fromX + (toX - fromX) / 2,
        labelY: fromY + (toY - fromY) / 2 - 8,
      })
    }
  }

  return {
    nodes: graphNodes,
    edges: graphEdges,
    width: GRAPH_PADDING * 2 + (maxDepth + 1) * GRAPH_NODE_WIDTH + maxDepth * GRAPH_COLUMN_GAP,
    height: GRAPH_PADDING * 2 + totalLeaves * GRAPH_NODE_HEIGHT + Math.max(0, totalLeaves - 1) * GRAPH_ROW_GAP,
  }
}

export interface PromptPanel {
  readonly id: string
  readonly title: string
  readonly detail: string
  readonly kind: 'target' | 'residual'
  readonly prompt: string
}

/** The prompt that made a generated node's image, from the split that made it. */
export const promptForGeneratedNode = (node: ExtractionNode, split: ExtractionSplit | undefined): PromptPanel | null => {
  if (!split) return null
  if (node.id === split.targetNodeId && split.targetPrompt) {
    return {
      id: `${split.id}-target-input`,
      title: 'Prompt used for this image',
      detail: `Target output from ${split.id}: ${split.instruction}`,
      kind: 'target',
      prompt: split.targetPrompt,
    }
  }
  if (node.id === split.residualNodeId && split.residualPrompt) {
    return {
      id: `${split.id}-residual-input`,
      title: 'Prompt used for this image',
      detail: `Residual output from ${split.id}: ${split.instruction}`,
      kind: 'residual',
      prompt: split.residualPrompt,
    }
  }
  return null
}

/** The prompts of the selected node: the one that made it, then the two its own split runs. */
export const promptPanelsForNode = (
  node: ExtractionNode,
  inputSplit: ExtractionSplit | undefined,
  outputSplit: ExtractionSplit | undefined,
): ReadonlyArray<PromptPanel> => {
  const panels: Array<PromptPanel> = []
  const generatedPrompt = promptForGeneratedNode(node, inputSplit)
  if (generatedPrompt) panels.push(generatedPrompt)
  if (outputSplit?.targetPrompt) {
    panels.push({
      id: `${outputSplit.id}-target-output`,
      title: 'Target prompt from this node',
      detail: `Creates ${outputSplit.targetNodeId}: ${outputSplit.instruction}`,
      kind: 'target',
      prompt: outputSplit.targetPrompt,
    })
  }
  if (outputSplit?.residualPrompt) {
    panels.push({
      id: `${outputSplit.id}-residual-output`,
      title: 'Residual prompt from this node',
      detail: `Creates ${outputSplit.residualNodeId}: ${outputSplit.instruction}`,
      kind: 'residual',
      prompt: outputSplit.residualPrompt,
    })
  }
  return panels
}

export const nodeImageUrl = (projectId: string, screenId: string, nodeId: string, version?: string) => {
  const base = `/api/projects/${projectId}/helpers/asset-extraction/screens/${screenId}/nodes/${nodeId}/image`
  return version ? `${base}?v=${encodeURIComponent(version)}` : base
}
