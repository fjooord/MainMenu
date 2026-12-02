import { existsSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { Option, Schema } from 'effect'
import type { MainMenuAgentContext } from '../../types/main-menu.js'

const DEFAULT_WORKSPACE_CATALOG = 'workspace.catalog.json'
const ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

const WorkspaceCatalogProject = Schema.Struct({
  id: Schema.mutableKey(Schema.optionalKey(Schema.Unknown)),
  name: Schema.mutableKey(Schema.optionalKey(Schema.Unknown)),
  root: Schema.mutableKey(Schema.optionalKey(Schema.Unknown)),
  enabled: Schema.mutableKey(Schema.optionalKey(Schema.Unknown))
})
type WorkspaceCatalogProject = typeof WorkspaceCatalogProject.Type

const WorkspaceCatalogFile = Schema.Struct({
  version: Schema.mutableKey(Schema.optionalKey(Schema.Unknown)),
  activeProjectId: Schema.mutableKey(Schema.optionalKey(Schema.Unknown)),
  projects: Schema.mutableKey(Schema.optionalKey(Schema.Unknown))
})
type WorkspaceCatalogFile = typeof WorkspaceCatalogFile.Type

// ResolveInput stays an interface: it is an argument inside main, never decoded.
interface ResolveInput {
  appRoot: string
  packagedWorkspacePath: string | null
  /** SCENE_ENGINE_WORKSPACE_CATALOG, read once in env.mts. */
  workspaceCatalog: string | null
  context?: MainMenuAgentContext | null
}

export const AgentWorkspace = Schema.Struct({
  projectId: Schema.mutableKey(Schema.NullOr(Schema.String)),
  name: Schema.mutableKey(Schema.NullOr(Schema.String)),
  cwd: Schema.mutableKey(Schema.String),
  source: Schema.mutableKey(Schema.Literals(["catalog", "app-root"])),
  catalogPath: Schema.mutableKey(Schema.NullOr(Schema.String)),
  manifestFile: Schema.mutableKey(Schema.NullOr(Schema.String)),
  sceneFile: Schema.mutableKey(Schema.NullOr(Schema.String)),
  assetRegistryFile: Schema.mutableKey(Schema.NullOr(Schema.String)),
  moduleRegistryFile: Schema.mutableKey(Schema.NullOr(Schema.String))
})
export type AgentWorkspace = typeof AgentWorkspace.Type

function configuredCatalogPath(appRoot: string, configured: string | null) {
  if (!configured) return null
  return path.isAbsolute(configured) ? configured : path.resolve(appRoot, configured)
}

function defaultCatalogPath(input: Pick<ResolveInput, 'appRoot' | 'packagedWorkspacePath'>) {
  if (input.packagedWorkspacePath) return path.join(input.packagedWorkspacePath, DEFAULT_WORKSPACE_CATALOG)
  return path.join(input.appRoot, DEFAULT_WORKSPACE_CATALOG)
}

function catalogPath(input: ResolveInput) {
  return configuredCatalogPath(input.appRoot, input.workspaceCatalog) ?? defaultCatalogPath(input)
}

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

const decodeCatalog = Schema.decodeUnknownOption(Schema.fromJsonString(WorkspaceCatalogFile))

function readCatalog(file: string): WorkspaceCatalogFile | null {
  if (!existsSync(file)) return null
  try {
    return Option.getOrNull(decodeCatalog(readFileSync(file, 'utf-8')))
  } catch {
    return null
  }
}

function projectRoot(catalogFile: string, project: WorkspaceCatalogProject): string | null {
  if (project.enabled === false || typeof project.root !== 'string' || !project.root.trim()) return null
  const root = path.resolve(path.dirname(catalogFile), project.root.trim())
  try {
    return statSync(root).isDirectory() ? root : null
  } catch {
    return null
  }
}

function externalProjectFiles(root: string, sceneId?: string | null) {
  const sceneFile = sceneId && ID_RE.test(sceneId) ? path.join(root, 'Assets', 'Scenes', sceneId, 'scene.json') : null
  return {
    manifestFile: path.join(root, 'ProjectSettings', 'project.json'),
    sceneFile,
    assetRegistryFile: path.join(root, 'ProjectSettings', 'registries', 'assets.json'),
    moduleRegistryFile: path.join(root, 'ProjectSettings', 'registries', 'modules.json'),
  }
}

function appRootWorkspace(appRoot: string, context?: MainMenuAgentContext | null): AgentWorkspace {
  return {
    projectId: context?.projectId ?? null,
    name: null,
    cwd: appRoot,
    source: 'app-root',
    catalogPath: null,
    manifestFile: null,
    sceneFile: null,
    assetRegistryFile: null,
    moduleRegistryFile: null,
  }
}

export function resolveAgentWorkspace(input: ResolveInput): AgentWorkspace {
  const file = catalogPath(input)
  const catalog = readCatalog(file)
  if (!catalog || catalog.version !== 1 || !Array.isArray(catalog.projects)) {
    return appRootWorkspace(input.appRoot, input.context)
  }

  const requestedProjectId = input.context?.projectId
  const activeProjectId = typeof catalog.activeProjectId === 'string' ? catalog.activeProjectId : null
  const projectId = requestedProjectId ?? activeProjectId
  const candidates = catalog.projects.filter(isObject) as WorkspaceCatalogProject[]
  const match = projectId
    ? candidates.find((project) => project.id === projectId)
    : candidates.find((project) => project.enabled !== false)

  if (!match || typeof match.id !== 'string' || !ID_RE.test(match.id)) {
    return appRootWorkspace(input.appRoot, input.context)
  }

  const root = projectRoot(file, match)
  if (!root) return appRootWorkspace(input.appRoot, input.context)

  return {
    projectId: match.id,
    name: typeof match.name === 'string' && match.name.trim() ? match.name.trim() : null,
    cwd: root,
    source: 'catalog',
    catalogPath: file,
    ...externalProjectFiles(root, input.context?.sceneId),
  }
}
