/**
 * GET /api/projects/:projectId/assets/:type/*path, the route the scene
 * renderer loads every asset from: it serves a file of the project's
 * Assets/Media folder with its content type, and refuses, with no file read,
 * every path that would leave that folder.
 */
import { beforeAll, describe, expect, test } from 'bun:test'
import path from 'node:path'

const workspace = path.join(import.meta.dir, 'fixtures/workspace')

let handle: typeof import('../server/app').handle

beforeAll(async () => {
  // The same catalog as routes.test.ts: the server reads its config once, at its first request.
  process.env.SCENE_ENGINE_WORKSPACE_CATALOG = path.join(workspace, 'workspace.catalog.json')
  handle = (await import('../server/app')).handle
})

const get = async (url: string) => {
  const response = await handle(new Request(`http://127.0.0.1${url}`))
  if (response === undefined) throw new Error(`no answer for ${url}`)
  return response
}

describe('a file of the project Assets folder', () => {
  test('a glyph SVG is served with its content type', async () => {
    const response = await get('/api/projects/demo/assets/glyph/generated/logo-6c18a4c770.svg')
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('image/svg+xml')
    expect(await response.text()).toContain('<circle cx="5"')
  })

  test('an image is served as bytes with its content type', async () => {
    const response = await get('/api/projects/demo/assets/image/keycap.png')
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('image/png')
    expect(new Uint8Array(await response.arrayBuffer()).slice(0, 4)).toEqual(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))
  })

  test('a missing file, an unknown type and an unknown project are 404', async () => {
    for (const url of ['/api/projects/demo/assets/image/missing.png', '/api/projects/demo/assets/scripts/logo-6c18a4c770.svg', '/api/projects/nope/assets/image/keycap.png']) {
      expect((await get(url)).status).toBe(404)
    }
  })
})

describe('a path that leaves the Assets folder is refused', () => {
  const refused = [
    // `..` segments, plain and percent-encoded (once and twice).
    '/api/projects/demo/assets/image/../../../ProjectSettings/project.json',
    '/api/projects/demo/assets/image/%2e%2e/%2e%2e/%2e%2e/ProjectSettings/project.json',
    '/api/projects/demo/assets/image/%252e%252e/%252e%252e/%252e%252e/ProjectSettings/project.json',
    // An absolute path, and a separator hidden in one segment.
    '/api/projects/demo/assets/image/%2Fetc%2Fpasswd',
    '/api/projects/demo/assets/image/..%2F..%2F..%2FProjectSettings%2Fproject.json',
    // A symlink to a file outside the folder, and one to a folder outside it.
    '/api/projects/demo/assets/image/escape.svg',
    '/api/projects/demo/assets/image/settings/project.json',
  ]
  for (const url of refused) {
    test(url, async () => {
      const response = await get(url)
      expect([400, 404]).toContain(response.status)
      const body = await response.text()
      expect(body).not.toContain('secret')
      expect(body).not.toContain('"entry"')
    })
  }
})
