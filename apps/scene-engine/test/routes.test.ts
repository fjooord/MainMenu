/**
 * The route table of the old Next.js app (every app/**\/page.tsx on React
 * main and its two redirect pages), checked against the flipped app: each
 * page URL is served the app and its router opens that page, and each
 * redirect lands on the target Next.js sent.
 */
import { beforeAll, describe, expect, test } from 'bun:test'
import path from 'node:path'
import { Option } from 'effect'
import { AppRoute } from '../ui/routes'

const workspace = path.join(import.meta.dir, 'fixtures/workspace')

/** Each page route of React main, with one URL that opens it and the route the app must pick. */
const PAGES: ReadonlyArray<readonly [nextPage: string, url: string, tag: AppRoute['_tag']]> = [
  ['app/page.tsx', '/', 'Dashboard'],
  ['app/editor/page.tsx', '/editor?project=demo&scene=fx', 'Editor'],
  ['app/scenes/[id]/page.tsx', '/scenes/title?project=demo&returnTo=%2F', 'Scene'],
  ['app/projects/[projectId]/page.tsx', '/projects/demo', 'Project'],
  ['app/projects/[projectId]/assets/page.tsx', '/projects/demo/assets?type=image', 'ProjectAssets'],
  ['app/projects/[projectId]/assets/upload/page.tsx', '/projects/demo/assets/upload', 'ProjectAssetUpload'],
  ['app/projects/[projectId]/asset-workbench/page.tsx', '/projects/demo/asset-workbench', 'AssetWorkbench'],
  ['app/projects/[projectId]/asset-workbench/assets/[assetId]/page.tsx', '/projects/demo/asset-workbench/assets/badge', 'AssetWorkbenchItem'],
  ['app/projects/[projectId]/component-workbench/page.tsx', '/projects/demo/component-workbench', 'ComponentWorkbench'],
  ['app/projects/[projectId]/screen-breakdown/page.tsx', '/projects/demo/screen-breakdown', 'ScreenBreakdown'],
  ['app/projects/[projectId]/screen-breakdown/screens/[screenId]/page.tsx', '/projects/demo/screen-breakdown/screens/title-card', 'ScreenWorkspace'],
  ['app/projects/[projectId]/settings/page.tsx', '/projects/demo/settings', 'ProjectSettings'],
]

/** Each redirect React main made, with the status and the Location it sent. */
const REDIRECTS: ReadonlyArray<readonly [from: string, status: number, location: string]> = [
  ['/upload', 307, '/projects/demo/assets/upload'],
  ['/upload?project=other', 307, '/projects/other/assets/upload'],
  ['/asset-library', 307, '/projects/demo/assets'],
  ['/asset-library?type=image', 307, '/projects/demo/assets?type=image'],
  ['/asset-library?project=other&type=audio', 307, '/projects/other/assets?type=audio'],
  ['/projects/demo/', 308, '/projects/demo'],
  ['/editor/?project=demo', 308, '/editor?project=demo'],
]

let handle: typeof import('../server/app').handle
let webDir: string

beforeAll(async () => {
  // The server reads its config once, at its first request, so the fixture catalog is set before it loads.
  process.env.SCENE_ENGINE_WORKSPACE_CATALOG = path.join(workspace, 'workspace.catalog.json')
  handle = (await import('../server/app')).handle
  webDir = path.join(import.meta.dir, 'fixtures/web')
})

const get = (url: string) => handle(new Request(new URL(url, 'http://127.0.0.1')), { webDir })

describe('every old Next.js page opens by its URL', () => {
  for (const [page, url, tag] of PAGES) {
    test(`${page}: ${url}`, async () => {
      const response = await get(url)
      expect(response?.status).toBe(200)
      expect(response?.headers.get('content-type')).toContain('text/html')
      const route = AppRoute.parse(url)
      expect(Option.map(route, (r) => r._tag)).toEqual(Option.some(tag))
    })
  }

  test('an unknown URL opens the not-found page', () => {
    expect(Option.map(AppRoute.parse('/no/such/page'), (r) => r._tag)).toEqual(Option.some('NotFound'))
  })
})

describe('every old redirect lands on the same target', () => {
  for (const [from, status, location] of REDIRECTS) {
    test(`${from} -> ${location}`, async () => {
      const response = await get(from)
      expect(response?.status).toBe(status)
      expect(response?.headers.get('location')).toBe(location)
    })
  }
})
