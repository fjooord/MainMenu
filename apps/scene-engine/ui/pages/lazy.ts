/**
 * The pages that do not show first, each in a chunk of its own. The import()
 * calls are the only references to their modules, so a page, its Layers and
 * the code only it uses stay out of the entry chunk.
 */
import { Component } from '@effect/ui'

export const DashboardPage = Component.lazy('DashboardPage', () => import('./dashboard/DashboardPage').then((module) => module.DashboardPage))
export const EditorPage = Component.lazy('EditorPage', () => import('./editor/EditorPage').then((module) => module.EditorPage))
export const ScenePage = Component.lazy('ScenePage', () => import('./scenes/ScenePage').then((module) => module.ScenePage))
export const ProjectPage = Component.lazy('ProjectPage', () => import('./projects/ProjectPage').then((module) => module.ProjectPage))
export const ProjectAssetsPage = Component.lazy('ProjectAssetsPage', () => import('./projects/assets/ProjectAssetsPage').then((module) => module.ProjectAssetsPage))
export const ProjectAssetUploadPage = Component.lazy('ProjectAssetUploadPage', () => import('./projects/assets/upload/ProjectAssetUploadPage').then((module) => module.ProjectAssetUploadPage))
export const AssetWorkbenchPage = Component.lazy('AssetWorkbenchPage', () => import('./projects/asset-workbench/AssetWorkbenchPage').then((module) => module.AssetWorkbenchPage))
export const AssetWorkbenchItemPage = Component.lazy('AssetWorkbenchItemPage', () => import('./projects/asset-workbench/assets/AssetWorkbenchItemPage').then((module) => module.AssetWorkbenchItemPage))
export const ComponentWorkbenchPage = Component.lazy('ComponentWorkbenchPage', () => import('./projects/component-workbench/ComponentWorkbenchPage').then((module) => module.ComponentWorkbenchPage))
export const ScreenBreakdownPage = Component.lazy('ScreenBreakdownPage', () => import('./projects/screen-breakdown/ScreenBreakdownPage').then((module) => module.ScreenBreakdownPage))
export const ScreenWorkspacePage = Component.lazy('ScreenWorkspacePage', () => import('./projects/screen-breakdown/screens/ScreenWorkspacePage').then((module) => module.ScreenWorkspacePage))
export const ProjectSettingsPage = Component.lazy('ProjectSettingsPage', () => import('./projects/settings/ProjectSettingsPage').then((module) => module.ProjectSettingsPage))
