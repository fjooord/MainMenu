/**
 * The route table of the old Next.js app (every app/**\/page.tsx on React
 * main and its two redirect pages), checked against the flipped app: each
 * page URL is served the app with the HTTP status React main sent, and its
 * router opens that page; each redirect lands on the target Next.js sent.
 * The statuses were read from React main serving the recording fixture.
 */
import { beforeAll, describe, expect, test } from 'bun:test'
import path from 'node:path'
import { Option } from 'effect'
import { AppRoute } from '../ui/routes'

const workspace = path.join(import.meta.dir, 'fixtures/workspace')

/**
 * Each page route of React main, with URLs that open it, the status main sent
 * for each, and the route the app must pick. A 404 row is a missing project,
 * asset or screen: the old server page called notFound(). The editor and the
 * scene preview were client pages, so main sent 200 even for a missing scene.
 */
const PAGES: ReadonlyArray<readonly [nextPage: string, url: string, status: number, tag: AppRoute['_tag']]> = [
  ['app/page.tsx', '/', 200, 'Dashboard'],
  ['app/editor/page.tsx', '/editor?project=demo&scene=fx', 200, 'Editor'],
  ['app/editor/page.tsx', '/editor?project=nope&scene=zzz', 200, 'Editor'],
  ['app/scenes/[id]/page.tsx', '/scenes/title?project=demo&returnTo=%2F', 200, 'Scene'],
  ['app/scenes/[id]/page.tsx', '/scenes/zzz?project=nope', 200, 'Scene'],
  ['app/projects/[projectId]/page.tsx', '/projects/demo', 200, 'Project'],
  ['app/projects/[projectId]/page.tsx', '/projects/nope', 404, 'Project'],
  ['app/projects/[projectId]/assets/page.tsx', '/projects/demo/assets?type=image', 200, 'ProjectAssets'],
  ['app/projects/[projectId]/assets/page.tsx', '/projects/nope/assets', 404, 'ProjectAssets'],
  ['app/projects/[projectId]/assets/upload/page.tsx', '/projects/demo/assets/upload', 200, 'ProjectAssetUpload'],
  ['app/projects/[projectId]/assets/upload/page.tsx', '/projects/nope/assets/upload', 404, 'ProjectAssetUpload'],
  ['app/projects/[projectId]/asset-workbench/page.tsx', '/projects/demo/asset-workbench', 200, 'AssetWorkbench'],
  ['app/projects/[projectId]/asset-workbench/page.tsx', '/projects/nope/asset-workbench', 404, 'AssetWorkbench'],
  ['app/projects/[projectId]/asset-workbench/assets/[assetId]/page.tsx', '/projects/demo/asset-workbench/assets/badge', 404, 'AssetWorkbenchItem'],
  ['app/projects/[projectId]/component-workbench/page.tsx', '/projects/demo/component-workbench', 200, 'ComponentWorkbench'],
  ['app/projects/[projectId]/component-workbench/page.tsx', '/projects/nope/component-workbench', 404, 'ComponentWorkbench'],
  ['app/projects/[projectId]/screen-breakdown/page.tsx', '/projects/demo/screen-breakdown', 200, 'ScreenBreakdown'],
  ['app/projects/[projectId]/screen-breakdown/page.tsx', '/projects/nope/screen-breakdown', 404, 'ScreenBreakdown'],
  ['app/projects/[projectId]/screen-breakdown/screens/[screenId]/page.tsx', '/projects/demo/screen-breakdown/screens/title-card', 200, 'ScreenWorkspace'],
  ['app/projects/[projectId]/screen-breakdown/screens/[screenId]/page.tsx', '/projects/demo/screen-breakdown/screens/nope', 404, 'ScreenWorkspace'],
  ['app/projects/[projectId]/settings/page.tsx', '/projects/demo/settings', 200, 'ProjectSettings'],
  ['app/projects/[projectId]/settings/page.tsx', '/projects/nope/settings', 404, 'ProjectSettings'],
  ['(no page)', '/projects/demo/xyz', 404, 'NotFound'],
  ['(no page)', '/no/such', 404, 'NotFound'],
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
  for (const [page, url, status, tag] of PAGES) {
    test(`${page}: ${url} -> ${status}`, async () => {
      const response = await get(url)
      expect(response?.status).toBe(status)
      expect(response?.headers.get('content-type')).toContain('text/html')
      const route = AppRoute.parse(url)
      expect(Option.map(route, (r) => r._tag)).toEqual(Option.some(tag))
    })
  }
})

test('an unknown /api URL answers 404 with the HTML page, as Next.js did', async () => {
  const response = await get('/api/projects/demo/helpers/asset-creation/assets/badge-art')
  expect(response?.status).toBe(404)
  expect(response?.headers.get('content-type')).toContain('text/html')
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
