/** The app's routes as Commands for the project pages: `AppNavigation.Editor.push({ search })`. */
import { Router } from '@effect/ui'
import { AppRoute } from '../../routes'

export const AppNavigation = Router.navigable(AppRoute)
