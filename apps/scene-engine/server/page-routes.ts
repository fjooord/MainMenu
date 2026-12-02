/**
 * The page-data routes of the project pages: what each old Next.js server
 * page read on the server, now an API answer that the page decodes with its
 * Schema from app/_engine/types/wire.ts. Same table shape as routes.ts.
 */
import type { ApiRoute } from './routes'

export const pageRoutes: ReadonlyArray<ApiRoute> = []
