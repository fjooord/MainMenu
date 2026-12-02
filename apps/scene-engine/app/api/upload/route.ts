import { writeFile, mkdir } from 'fs/promises'
import { existsSync } from 'fs'
import path from 'path'
import { Effect } from 'effect'
import { NextResponse } from 'next/server'
import { isAssetType, validateUpload, slugifyFilename } from '@/lib/asset-types'
import { assetRegistryPathEffect, readAssetRegistryEffect, writeAssetRegistryEffect } from '@/lib/asset-library'
import { resolveProjectPaths } from '@/lib/project-paths'
import { badRequest, fsTry, notFound, RouteFailure } from '@/server/errors'
import { runRoute } from '@/server/runtime'
import type { AssetContainer } from '@/types/scene'

function titleCaseFamily(slug: string): string {
  return slug
    .split('-')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

function uniqueSlug(base: string, used: Set<string>): string {
  if (!used.has(base)) return base
  let index = 2
  while (used.has(`${base}-${index}`)) index += 1
  return `${base}-${index}`
}

const formText = (form: FormData, key: string) => {
  const value = form.get(key)
  return typeof value === 'string' ? value : null
}

export function POST(req: Request) {
  return runRoute(
    Effect.gen(function* () {
      const form = yield* Effect.tryPromise({ try: () => req.formData(), catch: () => badRequest('Invalid form data') })
      const file = form.get('file')
      if (!(file instanceof File)) return yield* badRequest('No file uploaded')
      const typeRaw = formText(form, 'type')
      if (!typeRaw) return yield* badRequest('Missing type')

      const result = validateUpload({ type: typeRaw, mime: file.type, filename: file.name })
      if (!result.ok) return yield* badRequest(result.error)
      if (!isAssetType(typeRaw)) return yield* badRequest('Invalid asset type')
      const type = typeRaw
      const label = formText(form, 'label')?.trim() || undefined
      const projectId = formText(form, 'projectId')?.trim() || null
      if (!projectId) return yield* badRequest('Missing projectId')
      const projectPaths = resolveProjectPaths(projectId)
      if (!projectPaths) return yield* notFound('Project not found')

      const name = slugifyFilename(file.name)
      if (!name) return yield* new RouteFailure({ status: 500, error: 'Filename slugified to empty string' })
      const { slug, ext } = name
      const registry = yield* readAssetRegistryEffect(projectId)
      const id = uniqueSlug(slug, new Set(Object.keys(registry)))
      const dir = projectPaths.mediaDir(type)
      if (!existsSync(dir)) yield* fsTry('mkdir', dir, () => mkdir(dir, { recursive: true }))
      const filename = ext ? `${id}.${ext}` : id
      const diskPath = path.join(dir, filename)
      const bytes = yield* Effect.tryPromise({ try: () => file.arrayBuffer(), catch: () => badRequest('Upload could not be read') })
      yield* fsTry('write', diskPath, () => writeFile(diskPath, Buffer.from(bytes)))

      const logicalFile = type === 'font' ? `/fonts/${filename}` : `/assets/${type}/${filename}`
      const now = new Date().toISOString()
      const entry: AssetContainer = {
        type,
        file: logicalFile,
        ...(label !== undefined ? { label } : {}),
        scope: 'project',
        projectIds: [projectId],
        createdAt: now,
        updatedAt: now,
        ...(type === 'font' ? { family: titleCaseFamily(id), weight: 400, style: 'normal' } : {}),
      }
      registry[id] = entry
      const registryFile = yield* assetRegistryPathEffect(projectId)
      const registryDir = path.dirname(registryFile)
      yield* fsTry('mkdir', registryDir, () => mkdir(registryDir, { recursive: true }))
      yield* writeAssetRegistryEffect(registry, projectId)

      return NextResponse.json({
        id,
        type,
        file: entry.file,
        label: entry.label,
        scope: 'project',
        projectIds: [projectId],
      })
    }),
    { fallback: 'Upload failed' },
  )
}
