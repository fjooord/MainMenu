/**
 * The pages that do not show first, each in a chunk of its own. The import()
 * calls are the only references to their modules, so a page, its Layers and
 * the code only it uses stay out of the entry chunk.
 */
import { Component } from '@effect/ui'

export const DashboardPage = Component.lazy('DashboardPage', () => import('./dashboard/DashboardPage').then((module) => module.DashboardPage))
