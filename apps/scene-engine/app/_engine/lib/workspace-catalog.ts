import { existsSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { Effect, Schema } from "effect"
import { ServerConfig } from '@/server/config'
import { runServerSync } from '@/server/runtime'

export { DEFAULT_WORKSPACE_CATALOG, WORKSPACE_CATALOG_ENV } from '@/server/config'

const ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export const WorkspaceCatalogProject = Schema.Struct({
  id: Schema.mutableKey(Schema.String),
  name: Schema.mutableKey(Schema.optionalKey(Schema.String)),
  root: Schema.mutableKey(Schema.String),
  enabled: Schema.mutableKey(Schema.optionalKey(Schema.Boolean)),
  description: Schema.mutableKey(Schema.optionalKey(Schema.String))
})
export type WorkspaceCatalogProject = typeof WorkspaceCatalogProject.Type

export const WorkspaceCatalogProjectRecord = Schema.Struct({
  ...WorkspaceCatalogProject.fields,
  catalogPath: Schema.mutableKey(Schema.String),
  root: Schema.mutableKey(Schema.String)
})
export type WorkspaceCatalogProjectRecord = typeof WorkspaceCatalogProjectRecord.Type

export const WorkspaceCatalogDiagnostic = Schema.Struct({
  level: Schema.mutableKey(Schema.Literals(["warning", "error"])),
  code: Schema.mutableKey(Schema.String),
  message: Schema.mutableKey(Schema.String),
  projectId: Schema.mutableKey(Schema.optionalKey(Schema.String)),
  root: Schema.mutableKey(Schema.optionalKey(Schema.String))
})
export type WorkspaceCatalogDiagnostic = typeof WorkspaceCatalogDiagnostic.Type

export const WorkspaceCatalogResult = Schema.Struct({
  path: Schema.mutableKey(Schema.String),
  exists: Schema.mutableKey(Schema.Boolean),
  version: Schema.mutableKey(Schema.NullOr(Schema.Number)),
  activeProjectId: Schema.mutableKey(Schema.NullOr(Schema.String)),
  projects: Schema.mutableKey(Schema.mutable(Schema.Array(WorkspaceCatalogProjectRecord))),
  diagnostics: Schema.mutableKey(Schema.mutable(Schema.Array(WorkspaceCatalogDiagnostic)))
})
export type WorkspaceCatalogResult = typeof WorkspaceCatalogResult.Type

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

/** The catalog file: SCENE_ENGINE_WORKSPACE_CATALOG, or workspace.catalog.json in the working directory. */
export function workspaceCatalogPath(): string {
  return runServerSync(
    Effect.gen(function* () {
      return (yield* ServerConfig).catalogPath
    }),
  )
}

function diagnostic(input: WorkspaceCatalogDiagnostic): WorkspaceCatalogDiagnostic {
  return input
}

export function loadWorkspaceCatalog(catalogPath = workspaceCatalogPath()): WorkspaceCatalogResult {
  const out: WorkspaceCatalogResult = {
    path: catalogPath,
    exists: existsSync(catalogPath),
    version: null,
    activeProjectId: null,
    projects: [],
    diagnostics: [],
  }

  if (!out.exists) return out

  // The catalog is checked field by field below, so each problem gets its own diagnostic.
  let parsed: unknown
  try {
    parsed = JSON.parse(readFileSync(catalogPath, 'utf-8'))
  } catch (err) {
    out.diagnostics.push(diagnostic({
      level: 'error',
      code: 'catalog_unreadable',
      message: err instanceof Error ? err.message : 'Workspace catalog could not be read.',
    }))
    return out
  }

  if (!isObject(parsed)) {
    out.diagnostics.push(diagnostic({
      level: 'error',
      code: 'catalog_invalid_shape',
      message: 'Workspace catalog must be a JSON object.',
    }))
    return out
  }

  out.version = typeof parsed.version === 'number' ? parsed.version : null
  out.activeProjectId = typeof parsed.activeProjectId === 'string' ? parsed.activeProjectId : null
  if (out.version !== 1) {
    out.diagnostics.push(diagnostic({
      level: 'error',
      code: 'catalog_unsupported_version',
      message: `Unsupported workspace catalog version: ${String(parsed.version ?? 'missing')}.`,
    }))
    return out
  }
  if (!Array.isArray(parsed.projects)) {
    out.diagnostics.push(diagnostic({
      level: 'error',
      code: 'catalog_missing_projects',
      message: 'Workspace catalog must include a projects array.',
    }))
    return out
  }

  const seen = new Set<string>()
  const baseDir = path.dirname(catalogPath)
  for (const [index, project] of parsed.projects.entries()) {
    if (!isObject(project)) {
      out.diagnostics.push(diagnostic({
        level: 'error',
        code: 'project_invalid_shape',
        message: `Catalog project at index ${index} must be an object.`,
      }))
      continue
    }

    const id = typeof project.id === 'string' ? project.id.trim() : ''
    const rootRaw = typeof project.root === 'string' ? project.root.trim() : ''
    if (!ID_RE.test(id)) {
      out.diagnostics.push(diagnostic({
        level: 'error',
        code: 'project_invalid_id',
        message: `Catalog project at index ${index} has an invalid id.`,
        ...(id ? { projectId: id } : {}),
      }))
      continue
    }
    if (seen.has(id)) {
      out.diagnostics.push(diagnostic({
        level: 'error',
        code: 'project_duplicate_id',
        message: `Duplicate project id '${id}' in workspace catalog.`,
        projectId: id,
      }))
      continue
    }
    seen.add(id)

    if (project.enabled === false) {
      out.diagnostics.push(diagnostic({
        level: 'warning',
        code: 'project_disabled',
        message: `Project '${id}' is disabled in the workspace catalog.`,
        projectId: id,
      }))
      continue
    }
    if (!rootRaw) {
      out.diagnostics.push(diagnostic({
        level: 'error',
        code: 'project_missing_root',
        message: `Project '${id}' is missing a root path.`,
        projectId: id,
      }))
      continue
    }

    const root = path.resolve(baseDir, rootRaw)
    const info = existsSync(root) ? statSync(root) : null
    if (!info?.isDirectory()) {
      out.diagnostics.push(diagnostic({
        level: 'error',
        code: 'project_root_missing',
        message: `Project '${id}' root does not exist or is not a directory: ${rootRaw}`,
        projectId: id,
        root,
      }))
      continue
    }

    out.projects.push({
      id,
      ...(typeof project.name === 'string' && project.name.trim() ? { name: project.name.trim() } : {}),
      ...(typeof project.description === 'string' ? { description: project.description } : {}),
      ...(typeof project.enabled === 'boolean' ? { enabled: project.enabled } : {}),
      root,
      catalogPath,
    })
  }

  return out
}
