import { existsSync } from 'node:fs'
import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { Data, Effect, Option, Schema } from 'effect'
import { readAssetRegistryEffect, writeAssetRegistryEffect } from '@/lib/asset-library'
import { resolveProjectPaths } from '@/lib/project-paths'
import { fsTry } from '@/server/errors'
import { runServer } from '@/server/runtime'
import type { AssetContainer } from '@/types/scene'
import { AssetCreationRecord, type AssetCreationSummary } from './types'

const IMAGE_EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
}

export interface UploadedAssetFile {
  name: string
  type: string
  arrayBuffer: () => Promise<ArrayBuffer>
}

/** An id or upload that the asset-creation store does not accept. */
export class AssetCreationInvalid extends Data.TaggedError('AssetCreationInvalid')<{
  readonly message: string
}> {}

/** A project or asset creation that does not exist, or has no image to promote. */
export class AssetCreationNotFound extends Data.TaggedError('AssetCreationNotFound')<{
  readonly message: string
}> {}

function nowIso() {
  return new Date().toISOString()
}

function slugify(input: string) {
  const slug = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return slug || 'asset'
}

const SAFE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

const safeId = (id: string, label = 'id'): Effect.Effect<string, AssetCreationInvalid> =>
  SAFE_ID.test(id) ? Effect.succeed(id) : Effect.fail(new AssetCreationInvalid({ message: `Invalid ${label}: ${id}` }))

function uniqueId(base: string, exists: (id: string) => boolean) {
  const root = slugify(base)
  if (!exists(root)) return root

  let index = 2
  while (exists(`${root}-${index}`)) index += 1
  return `${root}-${index}`
}

/** The assets folder of a project. The project id is checked here. */
const assetsRoot = Effect.fn('assetCreation.assetsRoot')(function* (projectId: string) {
  const id = yield* safeId(projectId, 'project id')
  const projectPaths = resolveProjectPaths(id)
  if (!projectPaths) return yield* new AssetCreationNotFound({ message: `Project not found: ${id}` })
  return path.join(projectPaths.root, 'ProjectSettings', 'helpers', 'asset-creation', 'assets')
})

/** The paths of one asset creation. The asset id is checked here. */
const assetPaths = Effect.fn('assetCreation.assetPaths')(function* (projectId: string, assetId: string) {
  const root = yield* assetsRoot(projectId)
  const dir = path.join(root, yield* safeId(assetId, 'asset id'))
  return { dir, record: path.join(dir, 'asset-creation.json') }
})

const decodeRecord = Schema.decodeUnknownEffect(Schema.fromJsonString(AssetCreationRecord))

const readRecord = (filePath: string) =>
  fsTry('readFile', filePath, () => readFile(filePath, 'utf8')).pipe(Effect.flatMap(decodeRecord))

const writeText = (filePath: string, text: string) => fsTry('writeFile', filePath, () => writeFile(filePath, text, 'utf8'))

const makeDir = (dir: string) => fsTry('mkdir', dir, () => mkdir(dir, { recursive: true }))

const writeJson = (filePath: string, value: unknown) =>
  makeDir(path.dirname(filePath)).pipe(Effect.andThen(writeText(filePath, `${JSON.stringify(value, null, 2)}\n`)))

function imageExtension(file: UploadedAssetFile) {
  const byMime = IMAGE_EXTENSIONS[file.type]
  if (byMime) return Effect.succeed(byMime)

  const ext = path.extname(file.name).replace('.', '').toLowerCase()
  if (['png', 'jpg', 'jpeg', 'webp'].includes(ext)) return Effect.succeed(ext === 'jpeg' ? 'jpg' : ext)
  return Effect.fail(new AssetCreationInvalid({ message: 'Source image must be PNG, JPEG, or WebP.' }))
}

function contentTypeForPath(filePath: string) {
  const ext = path.extname(filePath).toLowerCase()
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg'
  if (ext === '.webp') return 'image/webp'
  if (ext === '.svg') return 'image/svg+xml'
  return 'image/png'
}

function summarize(record: AssetCreationRecord): AssetCreationSummary {
  return {
    id: record.id,
    name: record.name,
    sourceImage: record.sourceImage,
    renderImage: record.renderImage,
    promotedAssetId: record.promotedAssetId,
    updatedAt: record.updatedAt,
  }
}

export const readAssetCreations = Effect.fn('assetCreation.readAssetCreations')(function* (projectId: string) {
  const root = yield* assetsRoot(projectId)
  if (!existsSync(root)) return []

  const entries = yield* fsTry('readdir', root, () => readdir(root, { withFileTypes: true }))
  // A folder whose record is missing or unreadable is skipped.
  const records = yield* Effect.forEach(
    entries.filter((entry) => entry.isDirectory() && SAFE_ID.test(entry.name)),
    (entry) => {
      const file = path.join(root, entry.name, 'asset-creation.json')
      if (!existsSync(file)) return Effect.succeed(Option.none<AssetCreationRecord>())
      return readRecord(file).pipe(Effect.option)
    },
    { concurrency: 'unbounded' },
  )

  return records
    .flatMap((record) => (Option.isSome(record) ? [record.value] : []))
    .map(summarize)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
})

/** The facade for the asset workbench page. */
export function listAssetCreations(projectId: string): Promise<AssetCreationSummary[]> {
  return runServer(readAssetCreations(projectId))
}

export const readAssetCreation = Effect.fn('assetCreation.readAssetCreation')(function* (
  projectId: string,
  assetId: string,
) {
  const paths = yield* assetPaths(projectId, assetId)
  if (!existsSync(paths.record)) return null
  return yield* readRecord(paths.record)
})

/** The facade for the asset page. */
export function loadAssetCreation(projectId: string, assetId: string): Promise<AssetCreationRecord | null> {
  return runServer(readAssetCreation(projectId, assetId))
}

export const createAssetCreation = Effect.fn('assetCreation.createAssetCreation')(function* (input: {
  projectId: string
  name: string
  file: UploadedAssetFile
}) {
  const cleanedName = input.name.trim() || input.file.name.replace(/\.[^.]+$/, '')
  const root = yield* assetsRoot(input.projectId)
  yield* makeDir(root)
  const names = yield* fsTry('readdir', root, () => readdir(root)).pipe(Effect.orElseSucceed((): string[] => []))
  const existing = new Set(names.filter(Boolean))
  const assetId = uniqueId(cleanedName, (candidate) => existing.has(candidate))
  const paths = yield* assetPaths(input.projectId, assetId)
  yield* makeDir(paths.dir)

  const ext = yield* imageExtension(input.file)
  const sourceImage = `source.${ext}`
  const sourcePath = path.join(paths.dir, sourceImage)
  const bytes = yield* fsTry('arrayBuffer', sourcePath, () => input.file.arrayBuffer())
  yield* fsTry('writeFile', sourcePath, () => writeFile(sourcePath, Buffer.from(bytes)))

  const timestamp = nowIso()
  const record: AssetCreationRecord = {
    id: assetId,
    projectId: input.projectId,
    name: cleanedName,
    sourceImage,
    componentHtml: `<div class="asset-root">\n  <img class="asset-source" src="__SOURCE_IMAGE__" alt="" />\n</div>`,
    componentCss: [
      '.asset-root {',
      '  display: inline-grid;',
      '  place-items: center;',
      '  background: transparent;',
      '}',
      '',
      '.asset-source {',
      '  display: block;',
      '  max-width: 100%;',
      '  height: auto;',
      '}',
    ].join('\n'),
    renderImage: existsSync(path.join(paths.dir, 'render.png')) ? 'render.png' : null,
    promotedAssetId: null,
    createdAt: timestamp,
    updatedAt: timestamp,
  }
  yield* writeJson(paths.record, record)
  yield* writeText(path.join(paths.dir, 'component.html'), record.componentHtml)
  yield* writeText(path.join(paths.dir, 'component.css'), record.componentCss)
  return record
})

export const updateAssetCreation = Effect.fn('assetCreation.updateAssetCreation')(function* (input: {
  projectId: string
  assetId: string
  componentHtml: string
  componentCss: string
}) {
  const record = yield* readAssetCreation(input.projectId, input.assetId)
  if (!record) return yield* new AssetCreationNotFound({ message: `Asset creation not found: ${input.assetId}` })
  const paths = yield* assetPaths(input.projectId, input.assetId)
  const updated: AssetCreationRecord = {
    ...record,
    componentHtml: input.componentHtml,
    componentCss: input.componentCss,
    renderImage: existsSync(path.join(paths.dir, 'render.png')) ? 'render.png' : null,
    updatedAt: nowIso(),
  }
  yield* writeText(path.join(paths.dir, 'component.html'), updated.componentHtml)
  yield* writeText(path.join(paths.dir, 'component.css'), updated.componentCss)
  yield* writeJson(paths.record, updated)
  return updated
})

export const resolveAssetCreationFile = Effect.fn('assetCreation.resolveAssetCreationFile')(function* (
  projectId: string,
  assetId: string,
  kind: 'source' | 'render',
) {
  const record = yield* readAssetCreation(projectId, assetId)
  if (!record) return null
  const filename = kind === 'source' ? record.sourceImage : record.renderImage
  if (!filename) return null
  const paths = yield* assetPaths(projectId, assetId)
  const filePath = path.join(paths.dir, filename)
  if (!existsSync(filePath)) return null
  return { filePath, contentType: contentTypeForPath(filePath) }
})

export const promoteAssetCreation = Effect.fn('assetCreation.promoteAssetCreation')(function* (
  projectId: string,
  assetId: string,
) {
  const record = yield* readAssetCreation(projectId, assetId)
  if (!record) return yield* new AssetCreationNotFound({ message: `Asset creation not found: ${assetId}` })
  const projectPaths = resolveProjectPaths(projectId)
  if (!projectPaths) return yield* new AssetCreationNotFound({ message: `Project not found: ${projectId}` })

  const paths = yield* assetPaths(projectId, assetId)
  const source = record.renderImage ?? record.sourceImage
  const sourcePath = path.join(paths.dir, source)
  if (!existsSync(sourcePath)) {
    return yield* new AssetCreationNotFound({ message: 'No source or render image is available to promote.' })
  }

  const ext = path.extname(source).replace('.', '') || 'png'
  const registry = yield* readAssetRegistryEffect(projectId)
  const id = uniqueId(record.id, (candidate) => Boolean(registry[candidate]))
  const filename = `${id}.${ext}`
  const targetDir = projectPaths.mediaDir('image')
  yield* makeDir(targetDir)
  const targetPath = path.join(targetDir, filename)
  yield* fsTry('copyFile', targetPath, () => copyFile(sourcePath, targetPath))

  const timestamp = nowIso()
  const entry: AssetContainer = {
    type: 'image',
    file: `/assets/image/${filename}`,
    label: record.name,
    scope: 'project',
    projectIds: [projectId],
    createdAt: timestamp,
    updatedAt: timestamp,
  }
  registry[id] = entry
  yield* writeAssetRegistryEffect(registry, projectId)

  const updated: AssetCreationRecord = { ...record, promotedAssetId: id, updatedAt: timestamp }
  yield* writeJson(paths.record, updated)
  return { id, asset: entry, record: updated }
})
