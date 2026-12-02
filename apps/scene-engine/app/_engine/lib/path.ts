import type { SceneJson } from '@/types/scene'

export function resolveObject(
  scene: SceneJson,
  path: string,
): Record<string, unknown> | null {
  const [first = Number.NaN, ...rest] = path.split('.children.').map(Number)
  let current = scene.objects[first] as unknown as Record<string, unknown> | undefined
  if (!current) return null
  for (const index of rest) {
    const children = current.children as Record<string, unknown>[] | undefined
    if (!children) return null
    current = children[index]
    if (!current) return null
  }
  return current
}

export function isPathLocked(scene: SceneJson, path: string): boolean {
  const obj = resolveObject(scene, path)
  return obj?.locked === true
}

export function resolveObjectEl(
  scene: SceneJson,
  path: string,
  stage: HTMLElement,
): HTMLElement | null {
  const parts = path.split('.children.').map(Number)
  const [first = Number.NaN, ...rest] = parts
  const topLayerEls = stage.querySelectorAll<HTMLElement>(':scope > [data-layer-id]')
  const topEl = topLayerEls[first]
  if (!topEl || parts.length === 1) return topEl ?? null

  let currentLayer: Record<string, unknown> = scene.objects[first] as unknown as Record<string, unknown>
  let currentEl: Element = topEl

  for (const childIndex of rest) {
    const children = (currentLayer.children ?? []) as Record<string, unknown>[]
    const child = children[childIndex]
    if (!child) return null

    if (child.layer) {
      const svg = currentEl.querySelector('svg')
      if (!svg) return null
      const match = svg.querySelector(`[data-layer="${child.layer}"]`)
      if (match) {
        currentEl = match
        currentLayer = child
        continue
      }
    }

    if (child.type) {
      let foreignIndex = 0
      for (let i = 0; i < childIndex; i++) {
        if (children[i]?.type) foreignIndex++
      }
      const foreignObjects = currentEl.querySelectorAll(':scope > svg > foreignObject')
        ?? currentEl.querySelectorAll('svg > foreignObject')
      const fo = foreignObjects[foreignIndex]
      if (fo) {
        currentEl = fo as Element
        currentLayer = child
        continue
      }
    }

    return null
  }

  return currentEl as HTMLElement
}
