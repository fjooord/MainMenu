/** The plain-JS renderer modules (app/_engine/renderer), as the editor and the preview call them. */
declare module '@/renderer/scene-renderer' {
  import type { SceneJson } from '@/types/scene'
  import type { PostProcessingSettings } from '@/types/scene'
  export function renderScene(
    scene: SceneJson,
    root: HTMLElement,
    options?: {
      readonly events?: boolean
      readonly projectId?: string | null
      readonly postProcessing?: PostProcessingSettings | undefined
      readonly runtime?: { readonly projectId: string | null; readonly navigate: (sceneId: string) => void }
      /** A layer's asset failed to load; the renderer drew a placeholder for it. */
      readonly onAssetError?: (report: import('../../shared/asset-failures').AssetFailureReport) => void
    },
  ): Promise<void>
}

declare module '@/renderer/asset-registry' {
  import type { Registry } from '@/types/scene'
  export function loadRegistry(options?: { readonly projectId?: string | null }): Promise<Registry>
  export function getRegistry(): Registry | null
}

declare module '@/renderer/runtime-url' {
  export function resolveRuntimeUrl(path: string): string
}

declare module '@/renderer/font-registry' {
  import type { Registry } from '@/types/scene'
  export function fontEntriesFromRegistry(
    registry: Registry | null,
  ): ReadonlyArray<{ readonly id: string; readonly family: string; readonly file: string; readonly weight: number; readonly style: string }>
}
