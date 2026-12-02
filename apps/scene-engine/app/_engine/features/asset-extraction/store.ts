import { existsSync } from 'node:fs'
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { Config, Effect, Option, Redacted, Schema } from 'effect'
import { resolveProjectPaths } from '@/lib/project-paths'
import { discoverProjects, loadProject as loadSceneProject } from '@/lib/scenes'
import { fsTry } from '@/server/errors'
import { runServer } from '@/server/runtime'
import {
  causeMessage,
  ExtractionInvalid,
  ExtractionNotFound,
  ImageEditError,
  PromptDraftError,
  SplitConflict,
  SplitMissing,
} from './errors'
import { nowIso, safeId, splitInstructionLabel, uniqueId } from './ids'
import { buildSplitPromptDraftPrompt } from './split-prompt-draft'
import {
  ExtractionNode,
  ExtractionProject,
  ExtractionScreen,
  ExtractionSplit,
  type CatalogSuggestion,
  type ProjectScreenRef,
  type ProjectSummary,
  type ScreenWorkspaceData,
  type SplitPromptDraft,
} from './types'

const IMAGE_EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
}

export interface UploadedImageFile {
  name: string
  type: string
  arrayBuffer: () => Promise<ArrayBuffer>
}

// --- Paths -----------------------------------------------------------------
// Every id that comes from a caller is checked with safeId once, where the
// store resolves its paths. Ids the store writes itself (slugs, split node
// ids) and ids read back from its own files are trusted.

interface ProjectPaths {
  readonly root: string
  readonly projectJson: string
}

const projectPaths = Effect.fn('assetExtraction.projectPaths')(function* (projectId: string) {
  const id = yield* safeId(projectId, 'project id')
  const resolved = resolveProjectPaths(id)
  if (!resolved) return yield* new ExtractionNotFound({ message: `Project not found: ${id}` })
  const root = path.join(resolved.root, 'ProjectSettings', 'helpers', 'asset-extraction')
  return { root, projectJson: path.join(root, 'project.json') } satisfies ProjectPaths
})

function screenPathsIn(project: ProjectPaths, screenId: string) {
  const dir = path.join(project.root, 'screens', screenId)
  const nodeDir = (nodeId: string) => path.join(dir, 'nodes', nodeId)
  const splitDir = (splitId: string) => path.join(dir, 'splits', splitId)
  return {
    projectJson: project.projectJson,
    dir,
    screenJson: path.join(dir, 'screen.json'),
    nodeDir,
    nodeJson: (nodeId: string) => path.join(nodeDir(nodeId), 'node.json'),
    nodeImage: (node: ExtractionNode) => path.join(dir, node.imagePath),
    splitDir,
    splitJson: (splitId: string) => path.join(splitDir(splitId), 'split.json'),
  }
}

type ScreenPaths = ReturnType<typeof screenPathsIn>

const screenPaths = Effect.fn('assetExtraction.screenPaths')(function* (projectId: string, screenId: string) {
  const project = yield* projectPaths(projectId)
  return screenPathsIn(project, yield* safeId(screenId, 'screen id'))
})

// --- Files -----------------------------------------------------------------

const readJson = <A, I>(schema: Schema.Codec<A, I>, filePath: string) =>
  fsTry('readFile', filePath, () => readFile(filePath, 'utf8')).pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(Schema.fromJsonString(schema))),
  )

const writeText = (filePath: string, text: string) => fsTry('writeFile', filePath, () => writeFile(filePath, text, 'utf8'))

const writeJson = (filePath: string, value: unknown) =>
  fsTry('mkdir', path.dirname(filePath), () => mkdir(path.dirname(filePath), { recursive: true })).pipe(
    Effect.andThen(writeText(filePath, `${JSON.stringify(value, null, 2)}\n`)),
  )

const makeDir = (dir: string) => fsTry('mkdir', dir, () => mkdir(dir, { recursive: true }))

/** Removes a directory and ignores a failure, as `rm --force` does. */
const removeDir = (dir: string) => fsTry('rm', dir, () => rm(dir, { recursive: true, force: true })).pipe(Effect.ignore)

/** Reads a JSON file when it exists, or succeeds with null. */
const readJsonIfExists = <A, I>(schema: Schema.Codec<A, I>, filePath: string) =>
  existsSync(filePath) ? readJson(schema, filePath) : Effect.succeed(null)

const readPrompt = (filePath: string, fallback: string | undefined) =>
  fsTry('readFile', filePath, () => readFile(filePath, 'utf8')).pipe(
    Effect.map((text): string | undefined => text),
    Effect.orElseSucceed(() => fallback),
  )

const loadSplitWithPrompts = Effect.fn('assetExtraction.loadSplitWithPrompts')(function* (
  paths: ScreenPaths,
  splitId: string,
) {
  const split = yield* readJson(ExtractionSplit, paths.splitJson(splitId))
  const dir = paths.splitDir(splitId)
  const [targetPrompt, residualPrompt] = yield* Effect.all(
    [
      readPrompt(path.join(dir, 'target-prompt.txt'), split.targetPrompt),
      readPrompt(path.join(dir, 'residual-prompt.txt'), split.residualPrompt),
    ],
    { concurrency: 'unbounded' },
  )
  const { targetPrompt: _savedTarget, residualPrompt: _savedResidual, ...rest } = split
  const loaded: ExtractionSplit = { ...rest }
  const target = targetPrompt?.trim()
  const residual = residualPrompt?.trim()
  if (target !== undefined) loaded.targetPrompt = target
  if (residual !== undefined) loaded.residualPrompt = residual
  return loaded
})

const readSplits = (paths: ScreenPaths, screen: ExtractionScreen) =>
  Effect.forEach(screen.splitOrder, (splitId) => readJson(ExtractionSplit, paths.splitJson(splitId)), {
    concurrency: 'unbounded',
  })

function imageExtension(file: UploadedImageFile) {
  const byMime = IMAGE_EXTENSIONS[file.type]
  if (byMime) return Effect.succeed(byMime)

  const ext = path.extname(file.name).replace('.', '').toLowerCase()
  if (['png', 'jpg', 'jpeg', 'webp'].includes(ext)) return Effect.succeed(ext === 'jpeg' ? 'jpg' : ext)
  return Effect.fail(new ExtractionInvalid({ message: 'Source image must be PNG, JPEG, or WebP.' }))
}

// --- Projects and screens ----------------------------------------------------

export const listProjects = Effect.fn('assetExtraction.listProjects')(function* () {
  const summaries: ProjectSummary[] = []
  for (const descriptor of discoverProjects()) {
    const paths = yield* projectPaths(descriptor.id)
    if (!existsSync(paths.projectJson)) continue
    const project = yield* readJson(ExtractionProject, paths.projectJson).pipe(Effect.option)
    if (Option.isNone(project)) continue
    summaries.push({
      id: project.value.id,
      name: project.value.name,
      screenCount: project.value.screens.length,
      updatedAt: project.value.updatedAt,
    })
  }
  return summaries
})

export const readProject = Effect.fn('assetExtraction.readProject')(function* (projectId: string) {
  const paths = yield* projectPaths(projectId)
  return yield* readJsonIfExists(ExtractionProject, paths.projectJson)
})

/** The facade for the screen-breakdown page. */
export function loadProject(projectId: string): Promise<ExtractionProject | null> {
  return runServer(readProject(projectId))
}

export const ensureExtractionProject = Effect.fn('assetExtraction.ensureExtractionProject')(function* (
  projectId: string,
) {
  const existing = yield* readProject(projectId)
  if (existing) return existing

  const sceneProject = loadSceneProject(projectId)
  if (!sceneProject) return yield* new ExtractionNotFound({ message: `Project not found: ${projectId}` })

  const paths = yield* projectPaths(projectId)
  const timestamp = nowIso()
  const project: ExtractionProject = {
    id: projectId,
    name: sceneProject.name ?? projectId,
    screens: [],
    createdAt: timestamp,
    updatedAt: timestamp,
  }
  yield* writeJson(paths.projectJson, project)
  return project
})

const readScreen = (paths: ScreenPaths) => readJsonIfExists(ExtractionScreen, paths.screenJson)

const readNode = (paths: ScreenPaths, nodeId: string) => readJsonIfExists(ExtractionNode, paths.nodeJson(nodeId))

const workspaceAt = Effect.fn('assetExtraction.workspaceAt')(function* (paths: ScreenPaths) {
  const project = yield* readJsonIfExists(ExtractionProject, paths.projectJson)
  const screen = yield* readScreen(paths)
  if (!project || !screen) return null

  const nodes = yield* Effect.forEach(
    screen.nodeOrder,
    (nodeId) => readJson(ExtractionNode, paths.nodeJson(nodeId)),
    { concurrency: 'unbounded' },
  )
  const splits = yield* Effect.forEach(screen.splitOrder, (splitId) => loadSplitWithPrompts(paths, splitId), {
    concurrency: 'unbounded',
  })
  const workspace: ScreenWorkspaceData = { project, screen, nodes, splits }
  return workspace
})

export const readWorkspace = Effect.fn('assetExtraction.readWorkspace')(function* (
  projectId: string,
  screenId: string,
) {
  return yield* workspaceAt(yield* screenPaths(projectId, screenId))
})

/** The facade for the screen workspace page. */
export function loadWorkspace(projectId: string, screenId: string): Promise<ScreenWorkspaceData | null> {
  return runServer(readWorkspace(projectId, screenId))
}

/** Reloads the workspace after a write; the screen was just written, so it exists. */
const reloadWorkspace = Effect.fn('assetExtraction.reloadWorkspace')(function* (paths: ScreenPaths, failure: string) {
  const workspace = yield* workspaceAt(paths)
  if (!workspace) return yield* new ExtractionNotFound({ message: failure })
  return workspace
})

export const createProject = Effect.fn('assetExtraction.createProject')(function* (name: string) {
  const match = discoverProjects().find((project) => project.name === name || project.id === name)
  if (!match) {
    return yield* new ExtractionNotFound({
      message: 'Extraction workspaces are now created from an existing Scene Engine project.',
    })
  }
  return yield* ensureExtractionProject(match.id)
})

export const updateProjectName = Effect.fn('assetExtraction.updateProjectName')(function* (
  projectId: string,
  name: string,
) {
  const project = yield* readProject(projectId)
  if (!project) return yield* new ExtractionNotFound({ message: `Project not found: ${projectId}` })

  const cleanedName = name.trim()
  if (!cleanedName) return yield* new ExtractionInvalid({ message: 'Project name is required.' })

  const updated: ExtractionProject = { ...project, name: cleanedName, updatedAt: nowIso() }
  const paths = yield* projectPaths(projectId)
  yield* writeJson(paths.projectJson, updated)
  return updated
})

export const createScreen = Effect.fn('assetExtraction.createScreen')(function* (
  projectId: string,
  name: string,
  file: UploadedImageFile,
) {
  const project = yield* ensureExtractionProject(projectId)
  const cleanedName = name.trim()
  if (!cleanedName) return yield* new ExtractionInvalid({ message: 'Screen name is required.' })

  const screenId = uniqueId(cleanedName, (candidate) => project.screens.some((screen) => screen.id === candidate))
  const paths = yield* screenPaths(projectId, screenId)
  yield* makeDir(path.join(paths.dir, 'nodes'))
  yield* makeDir(path.join(paths.dir, 'splits'))

  const ext = yield* imageExtension(file)
  const sourceImage = `source.${ext}`
  const sourcePath = path.join(paths.dir, sourceImage)
  const bytes = yield* fsTry('arrayBuffer', sourcePath, () => file.arrayBuffer())
  yield* fsTry('writeFile', sourcePath, () => writeFile(sourcePath, Buffer.from(bytes)))

  const timestamp = nowIso()
  const rootNode: ExtractionNode = {
    id: 'root',
    projectId,
    screenId,
    parentId: null,
    splitId: null,
    kind: 'source',
    label: 'Source screen',
    imagePath: sourceImage,
    depth: 0,
    status: 'active',
    instruction: null,
    createdAt: timestamp,
    updatedAt: timestamp,
  }
  yield* writeJson(paths.nodeJson(rootNode.id), rootNode)

  const screen: ExtractionScreen = {
    id: screenId,
    projectId,
    name: cleanedName,
    sourceImage,
    rootNodeId: rootNode.id,
    nodeOrder: [rootNode.id],
    splitOrder: [],
    catalogSuggestions: defaultCatalogSuggestions(),
    createdAt: timestamp,
    updatedAt: timestamp,
  }
  yield* writeJson(paths.screenJson, screen)

  const screenRef: ProjectScreenRef = { id: screen.id, name: screen.name, createdAt: timestamp, updatedAt: timestamp }
  const updatedProject: ExtractionProject = {
    ...project,
    screens: [...project.screens, screenRef],
    updatedAt: timestamp,
  }
  yield* writeJson(paths.projectJson, updatedProject)
  return screen
})

// --- Splits ------------------------------------------------------------------

interface SplitTarget {
  readonly projectId: string
  readonly screenId: string
  readonly parentNodeId: string
}

/** Loads the screen and the parent node a split acts on. */
const loadSplitParent = Effect.fn('assetExtraction.loadSplitParent')(function* (input: SplitTarget) {
  const paths = yield* screenPaths(input.projectId, input.screenId)
  const parentNodeId = yield* safeId(input.parentNodeId, 'node id')
  const screen = yield* readScreen(paths)
  const project = yield* readJsonIfExists(ExtractionProject, paths.projectJson)
  const parent = yield* readNode(paths, parentNodeId)
  if (!project || !screen || !parent) {
    return yield* new ExtractionNotFound({ message: 'Project, screen, or parent node was not found.' })
  }
  return { paths, screen, parent }
})

const ALREADY_SPLIT = 'This image already has a split. Select its target or residual child to continue decomposing.'

export const createSplit = Effect.fn('assetExtraction.createSplit')(function* (
  input: SplitTarget & { instruction: string; targetPrompt: string; residualPrompt: string },
) {
  const { paths, screen, parent } = yield* loadSplitParent(input)

  const instruction = input.instruction.trim()
  if (!instruction) return yield* new ExtractionInvalid({ message: 'Split instruction is required.' })

  const existingSplits = yield* readSplits(paths, screen)
  if (existingSplits.some((split) => split.parentNodeId === parent.id)) {
    return yield* new SplitConflict({ message: ALREADY_SPLIT })
  }

  const timestamp = nowIso()
  const nextNumber = screen.splitOrder.length + 1
  const splitId = uniqueId(`split-${String(nextNumber).padStart(3, '0')}`, (candidate) =>
    screen.splitOrder.includes(candidate),
  )
  const baseLabel = splitInstructionLabel(instruction)
  const targetNodeId = `${splitId}-target`
  const residualNodeId = `${splitId}-residual`
  const targetPrompt = input.targetPrompt.trim()
  const residualPrompt = input.residualPrompt.trim()
  if (!targetPrompt || !residualPrompt) {
    return yield* new ExtractionInvalid({
      message: 'Target and residual prompts are required. Draft prompts before confirming the split.',
    })
  }

  const childNode = (id: string, kind: 'target' | 'residual', label: string): ExtractionNode => ({
    id,
    projectId: input.projectId,
    screenId: input.screenId,
    parentId: parent.id,
    splitId,
    kind,
    label,
    imagePath: path.join('nodes', id, 'image.png'),
    depth: parent.depth + 1,
    status: 'generated',
    instruction,
    createdAt: timestamp,
    updatedAt: timestamp,
  })
  const targetNode = childNode(targetNodeId, 'target', `Target: ${baseLabel}`)
  const residualNode = childNode(residualNodeId, 'residual', `Residual after: ${baseLabel}`)

  yield* makeDir(paths.nodeDir(targetNode.id))
  yield* makeDir(paths.nodeDir(residualNode.id))
  const imageEditMetadata = yield* runSplitImageEdits({
    sourceImagePath: paths.nodeImage(parent),
    targetPrompt,
    residualPrompt,
    targetOutputPath: paths.nodeImage(targetNode),
    residualOutputPath: paths.nodeImage(residualNode),
  }).pipe(
    Effect.onError(() =>
      Effect.all([removeDir(paths.nodeDir(targetNode.id)), removeDir(paths.nodeDir(residualNode.id))], {
        concurrency: 'unbounded',
      }),
    ),
  )
  yield* writeJson(paths.nodeJson(targetNode.id), targetNode)
  yield* writeJson(paths.nodeJson(residualNode.id), residualNode)

  const split: ExtractionSplit = {
    id: splitId,
    projectId: input.projectId,
    screenId: input.screenId,
    parentNodeId: parent.id,
    instruction,
    targetNodeId,
    residualNodeId,
    status: 'generated',
    targetPrompt,
    residualPrompt,
    createdAt: timestamp,
    updatedAt: timestamp,
  }

  const splitPath = paths.splitDir(splitId)
  yield* makeDir(splitPath)
  yield* writeJson(paths.splitJson(splitId), split)
  yield* writeJson(path.join(splitPath, 'request.json'), {
    split_id: splitId,
    parent_node_id: parent.id,
    instruction,
    outputs: { target_node_id: targetNode.id, residual_node_id: residualNode.id },
    prompts: { target: targetPrompt, residual: residualPrompt },
    image_generation: imageEditMetadata,
  })
  yield* writeText(path.join(splitPath, 'target-prompt.txt'), targetPrompt)
  yield* writeText(path.join(splitPath, 'residual-prompt.txt'), residualPrompt)

  const updatedScreen: ExtractionScreen = {
    ...screen,
    nodeOrder: [...screen.nodeOrder, targetNode.id, residualNode.id],
    splitOrder: [...screen.splitOrder, split.id],
    updatedAt: timestamp,
  }
  yield* writeJson(paths.screenJson, updatedScreen)
  yield* touchProjectScreen(paths, input.screenId, timestamp)
  return yield* reloadWorkspace(paths, 'Failed to reload workspace after split.')
})

export const draftSplitPrompts = Effect.fn('assetExtraction.draftSplitPrompts')(function* (
  input: SplitTarget & { instruction: string },
) {
  const { paths, screen, parent } = yield* loadSplitParent(input)

  const instruction = input.instruction.trim()
  if (!instruction) return yield* new ExtractionInvalid({ message: 'Split instruction is required.' })

  const splits = yield* readSplits(paths, screen)
  if (splits.some((split) => split.parentNodeId === parent.id)) {
    return yield* new SplitConflict({ message: ALREADY_SPLIT })
  }
  return yield* draftSplitPromptsWithModel({ imagePath: paths.nodeImage(parent), parent, instruction })
})

export const generateNodeSplitImages = Effect.fn('assetExtraction.generateNodeSplitImages')(function* (
  input: SplitTarget,
) {
  const { paths, screen, parent } = yield* loadSplitParent(input)

  const splits = yield* Effect.forEach(screen.splitOrder, (splitId) => loadSplitWithPrompts(paths, splitId), {
    concurrency: 'unbounded',
  })
  const split = splits.find((candidate) => candidate.parentNodeId === parent.id)
  if (!split) return yield* new SplitMissing({ message: 'This image does not have a split to generate.' })

  const targetNode = yield* readNode(paths, split.targetNodeId)
  const residualNode = yield* readNode(paths, split.residualNodeId)
  if (!targetNode || !residualNode) {
    return yield* new ExtractionNotFound({ message: 'Split target or residual node was not found.' })
  }

  const targetPrompt = split.targetPrompt?.trim()
  const residualPrompt = split.residualPrompt?.trim()
  if (!targetPrompt || !residualPrompt) {
    return yield* new ExtractionInvalid({
      message: 'Split image generation requires the saved target and residual prompts.',
    })
  }

  const timestamp = nowIso()
  const updatedTargetNode: ExtractionNode = {
    ...targetNode,
    imagePath: path.join('nodes', targetNode.id, 'image.png'),
    status: 'generated',
    updatedAt: timestamp,
  }
  const updatedResidualNode: ExtractionNode = {
    ...residualNode,
    imagePath: path.join('nodes', residualNode.id, 'image.png'),
    status: 'generated',
    updatedAt: timestamp,
  }

  const imageEditMetadata = yield* runSplitImageEdits({
    sourceImagePath: paths.nodeImage(parent),
    targetPrompt,
    residualPrompt,
    targetOutputPath: paths.nodeImage(updatedTargetNode),
    residualOutputPath: paths.nodeImage(updatedResidualNode),
  })

  const updatedSplit: ExtractionSplit = { ...split, status: 'generated', updatedAt: timestamp }

  yield* writeJson(paths.nodeJson(updatedTargetNode.id), updatedTargetNode)
  yield* writeJson(paths.nodeJson(updatedResidualNode.id), updatedResidualNode)
  yield* writeJson(paths.splitJson(updatedSplit.id), updatedSplit)
  yield* writeJson(path.join(paths.splitDir(split.id), 'generation-result.json'), imageEditMetadata)
  yield* touchProjectScreen(paths, input.screenId, timestamp)
  return yield* reloadWorkspace(paths, 'Failed to reload workspace after generating split images.')
})

export const setNodeFinal = Effect.fn('assetExtraction.setNodeFinal')(function* (input: {
  projectId: string
  screenId: string
  nodeId: string
  final: boolean
}) {
  const paths = yield* screenPaths(input.projectId, input.screenId)
  const nodeId = yield* safeId(input.nodeId, 'node id')
  const node = yield* readNode(paths, nodeId)
  if (!node) return yield* new ExtractionNotFound({ message: `Node not found: ${input.nodeId}` })
  const timestamp = nowIso()
  const updated: ExtractionNode = { ...node, status: input.final ? 'final' : 'active', updatedAt: timestamp }
  yield* writeJson(paths.nodeJson(nodeId), updated)
  yield* touchProjectScreen(paths, input.screenId, timestamp)
  return updated
})

export const deleteNodeSplit = Effect.fn('assetExtraction.deleteNodeSplit')(function* (input: SplitTarget) {
  const { paths, screen, parent } = yield* loadSplitParent(input)

  const splits = yield* readSplits(paths, screen)
  const initialSplits = splits.filter((split) => split.parentNodeId === parent.id)
  if (initialSplits.length === 0) {
    return yield* new SplitMissing({ message: 'This image does not have a split to delete.' })
  }

  const splitsByParent = new Map<string, ExtractionSplit[]>()
  for (const split of splits) {
    const current = splitsByParent.get(split.parentNodeId) ?? []
    current.push(split)
    splitsByParent.set(split.parentNodeId, current)
  }

  const splitIdsToDelete = new Set<string>()
  const nodeIdsToDelete = new Set<string>()

  function markSplit(split: ExtractionSplit) {
    if (splitIdsToDelete.has(split.id)) return
    splitIdsToDelete.add(split.id)

    for (const nodeId of [split.targetNodeId, split.residualNodeId]) {
      nodeIdsToDelete.add(nodeId)
      for (const childSplit of splitsByParent.get(nodeId) ?? []) {
        markSplit(childSplit)
      }
    }
  }

  for (const split of initialSplits) {
    markSplit(split)
  }

  const timestamp = nowIso()
  const updatedScreen: ExtractionScreen = {
    ...screen,
    nodeOrder: screen.nodeOrder.filter((nodeId) => !nodeIdsToDelete.has(nodeId)),
    splitOrder: screen.splitOrder.filter((splitId) => !splitIdsToDelete.has(splitId)),
    updatedAt: timestamp,
  }

  yield* writeJson(paths.screenJson, updatedScreen)
  yield* Effect.forEach(splitIdsToDelete, (splitId) => removeDir(paths.splitDir(splitId)), {
    concurrency: 'unbounded',
  })
  yield* Effect.forEach(nodeIdsToDelete, (nodeId) => removeDir(paths.nodeDir(nodeId)), {
    concurrency: 'unbounded',
  })
  yield* touchProjectScreen(paths, input.screenId, timestamp)
  return yield* reloadWorkspace(paths, 'Failed to reload workspace after deleting split.')
})

export const resolveNodeImage = Effect.fn('assetExtraction.resolveNodeImage')(function* (
  projectId: string,
  screenId: string,
  nodeId: string,
) {
  const paths = yield* screenPaths(projectId, screenId)
  const node = yield* readNode(paths, yield* safeId(nodeId, 'node id'))
  if (!node) return null
  const filePath = paths.nodeImage(node)
  if (!existsSync(filePath)) return null
  return { filePath, contentType: contentTypeForPath(filePath) }
})

const touchProjectScreen = Effect.fn('assetExtraction.touchProjectScreen')(function* (
  paths: ScreenPaths,
  screenId: string,
  timestamp: string,
) {
  const project = yield* readJsonIfExists(ExtractionProject, paths.projectJson)
  if (!project) return
  const updatedProject: ExtractionProject = {
    ...project,
    screens: project.screens.map((screen) => (screen.id === screenId ? { ...screen, updatedAt: timestamp } : screen)),
    updatedAt: timestamp,
  }
  yield* writeJson(paths.projectJson, updatedProject)
})

function defaultCatalogSuggestions(): CatalogSuggestion[] {
  return [
    {
      id: 'background-vs-interface',
      label: 'Background vs interface',
      description: 'Start by splitting the back plate or animated field from the foreground UI.',
      instruction: 'extract the background layer behind the menu interface',
    },
    {
      id: 'primary-group',
      label: 'Primary grouped UI',
      description: 'Pull out the dominant menu assembly before breaking it into panels and buttons.',
      instruction: 'extract the main menu interface group',
    },
    {
      id: 'highlight-state',
      label: 'Highlight or selector',
      description: 'Separate the active-state artwork from the base menu item once the group is isolated.',
      instruction: 'extract the active highlight or selector overlay',
    },
  ]
}

// --- Image edits (OpenAI) ------------------------------------------------------

const ImageSettings = Config.all({
  mode: Config.option(Config.String('ASSET_PIPELINE_IMAGE_MODE')),
  model: Config.String('ASSET_PIPELINE_IMAGE_MODEL').pipe(Config.withDefault('gpt-image-2')),
  size: Config.String('ASSET_PIPELINE_IMAGE_SIZE').pipe(Config.withDefault('auto')),
  quality: Config.String('ASSET_PIPELINE_IMAGE_QUALITY').pipe(Config.withDefault('high')),
})

const runSplitImageEdits = Effect.fn('assetExtraction.runSplitImageEdits')(function* (input: {
  sourceImagePath: string
  targetPrompt: string
  residualPrompt: string
  targetOutputPath: string
  residualOutputPath: string
}) {
  const settings = yield* ImageSettings
  if (Option.getOrUndefined(settings.mode) === 'placeholder') {
    yield* Effect.all(
      [input.targetOutputPath, input.residualOutputPath].map((outputPath) =>
        fsTry('copyFile', outputPath, () => copyFile(input.sourceImagePath, outputPath)),
      ),
      { concurrency: 'unbounded' },
    )
    return { mode: 'placeholder', model: null, size: null, quality: null, output_format: null }
  }

  const { model, size, quality } = settings
  const outputFormat = 'png'
  const edit = (prompt: string, outputPath: string) =>
    editImageWithOpenAI({ sourceImagePath: input.sourceImagePath, prompt, outputPath, model, size, quality, outputFormat })
  const [target, residual] = yield* Effect.all(
    [edit(input.targetPrompt, input.targetOutputPath), edit(input.residualPrompt, input.residualOutputPath)],
    { concurrency: 'unbounded' },
  )

  return { mode: 'openai-image-edit', model, size, quality, output_format: outputFormat, target, residual }
})

const OpenAiImagePayload = Schema.Struct({
  data: Schema.optionalKey(Schema.Array(Schema.Struct({ b64_json: Schema.optionalKey(Schema.String) }))),
  error: Schema.optionalKey(Schema.Struct({ message: Schema.optionalKey(Schema.String) })),
})
type OpenAiImagePayload = typeof OpenAiImagePayload.Type

/** A body that is not the expected JSON is kept as the error message, as the API's own text. */
const decodeOpenAiImagePayload = (text: string): OpenAiImagePayload =>
  Option.getOrElse(Schema.decodeUnknownOption(Schema.fromJsonString(OpenAiImagePayload))(text), () => ({
    error: { message: text },
  }))

/** Reads an API key; an unset or empty key is None. */
const apiKey = (name: string) =>
  Config.option(Config.Redacted(name)).pipe(
    Effect.map(Option.filter((key) => Redacted.value(key) !== '')),
  )

const editImageWithOpenAI = Effect.fn('assetExtraction.editImageWithOpenAI')(function* (input: {
  sourceImagePath: string
  prompt: string
  outputPath: string
  model: string
  size: string
  quality: string
  outputFormat: 'png'
}) {
  const key = yield* apiKey('OPENAI_API_KEY')
  if (Option.isNone(key)) {
    return yield* new ImageEditError({
      message:
        'OPENAI_API_KEY is required to generate split images. Set ASSET_PIPELINE_IMAGE_MODE=placeholder to create placeholder copies instead.',
    })
  }

  const sourceBytes = yield* fsTry('readFile', input.sourceImagePath, () => readFile(input.sourceImagePath))
  const form = new FormData()
  form.append('model', input.model)
  form.append('prompt', input.prompt)
  form.append(
    'image',
    new Blob([new Uint8Array(sourceBytes)], { type: contentTypeForPath(input.sourceImagePath) }),
    path.basename(input.sourceImagePath),
  )
  if (input.size) form.append('size', input.size)
  if (input.quality) form.append('quality', input.quality)
  form.append('output_format', input.outputFormat)

  const failed = (cause: unknown) => new ImageEditError({ message: causeMessage(cause), cause })
  const response = yield* Effect.tryPromise({
    try: () =>
      fetch('https://api.openai.com/v1/images/edits', {
        method: 'POST',
        headers: { authorization: `Bearer ${Redacted.value(key.value)}` },
        body: form,
      }),
    catch: failed,
  })
  const responseText = yield* Effect.tryPromise({ try: () => response.text(), catch: failed })
  const payload: OpenAiImagePayload = responseText ? decodeOpenAiImagePayload(responseText) : {}

  if (!response.ok) {
    const detail = payload.error?.message
    return yield* new ImageEditError({ message: `Image edit failed: ${response.status}${detail ? ` ${detail}` : ''}` })
  }

  const imageBase64 = payload.data?.[0]?.b64_json
  if (!imageBase64) return yield* new ImageEditError({ message: 'Image edit response did not include image data.' })

  yield* fsTry('writeFile', input.outputPath, () => writeFile(input.outputPath, Buffer.from(imageBase64, 'base64')))
  return { bytes: Buffer.byteLength(imageBase64, 'base64') }
})

// --- Prompt drafts (Anthropic) -------------------------------------------------

const TextPart = Schema.Struct({ text: Schema.optionalKey(Schema.Unknown) })

/** The Messages API body; `output_text` and `output` cover a Responses-style body. */
const PromptModelResponse = Schema.Struct({
  content: Schema.optionalKey(Schema.Array(TextPart)),
  output_text: Schema.optionalKey(Schema.Unknown),
  output: Schema.optionalKey(Schema.Unknown),
})
type PromptModelResponse = typeof PromptModelResponse.Type

const OutputItem = Schema.Struct({ content: Schema.optionalKey(Schema.Array(TextPart)) })
const decodeOutputItem = Schema.decodeUnknownOption(OutputItem)

const PromptDraftFields = Schema.Struct({ targetPrompt: Schema.String, residualPrompt: Schema.String })
const decodePromptDraftFields = Schema.decodeUnknownEffect(Schema.fromJsonString(PromptDraftFields))

const PromptSettings = Config.String('ASSET_PIPELINE_PROMPT_MODEL').pipe(Config.withDefault('claude-opus-4-7'))

const draftSplitPromptsWithModel = Effect.fn('assetExtraction.draftSplitPromptsWithModel')(function* (input: {
  imagePath: string
  parent: ExtractionNode
  instruction: string
}) {
  const key = yield* apiKey('ANTHROPIC_API_KEY')
  if (Option.isNone(key)) {
    return yield* new PromptDraftError({ message: 'ANTHROPIC_API_KEY is required to draft target and residual prompts.' })
  }

  const model = yield* PromptSettings
  const imageBytes = yield* fsTry('readFile', input.imagePath, () => readFile(input.imagePath))

  const failed = (cause: unknown) => new PromptDraftError({ message: causeMessage(cause), cause })
  const response = yield* Effect.tryPromise({
    try: () =>
      fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'x-api-key': Redacted.value(key.value),
          'anthropic-version': '2023-06-01',
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          model,
          max_tokens: 2048,
          messages: [
            {
              role: 'user',
              content: [
                {
                  type: 'image',
                  source: {
                    type: 'base64',
                    media_type: contentTypeForPath(input.imagePath),
                    data: imageBytes.toString('base64'),
                  },
                },
                { type: 'text', text: buildSplitPromptDraftPrompt(input.instruction) },
              ],
            },
          ],
        }),
      }),
    catch: failed,
  })

  if (!response.ok) {
    const detail = yield* Effect.tryPromise({ try: () => response.text(), catch: failed }).pipe(
      Effect.orElseSucceed(() => ''),
    )
    return yield* new PromptDraftError({
      message: `Anthropic prompt draft call failed: ${response.status}${detail ? ` ${detail}` : ''}`,
    })
  }

  const invalid = () => new PromptDraftError({ message: 'Prompt draft model returned an invalid response.' })
  const body = yield* Effect.tryPromise({ try: () => response.json(), catch: invalid })
  const payload = yield* Schema.decodeUnknownEffect(PromptModelResponse)(body).pipe(Effect.mapError(invalid))
  const text = extractResponseText(payload)
  if (text === null) {
    return yield* new PromptDraftError({ message: 'Prompt draft model response did not include output text.' })
  }
  const parsed = yield* decodePromptDraftFields(extractJsonObjectText(text)).pipe(
    Effect.mapError(
      () => new PromptDraftError({ message: 'Prompt draft model response did not include target and residual prompts.' }),
    ),
  )

  const draft: SplitPromptDraft = {
    parentNodeId: input.parent.id,
    instruction: input.instruction,
    targetPrompt: parsed.targetPrompt.trim(),
    residualPrompt: parsed.residualPrompt.trim(),
    source: 'model',
    model,
    createdAt: nowIso(),
  }
  return draft
})

const partText = (part: typeof TextPart.Type) => (typeof part.text === 'string' ? part.text : '')

/** The model's text, or null when the response has none. */
function extractResponseText(payload: PromptModelResponse): string | null {
  if (payload.content) {
    const text = payload.content.map(partText).join('').trim()
    if (text) return text
  }

  if (typeof payload.output_text === 'string') return payload.output_text
  if (!Array.isArray(payload.output)) return null

  for (const item of payload.output) {
    const decoded = decodeOutputItem(item)
    if (Option.isNone(decoded)) continue
    for (const part of decoded.value.content ?? []) {
      if (typeof part.text === 'string') return part.text
    }
  }
  return null
}

function extractJsonObjectText(text: string) {
  const trimmed = text.trim()
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i)
  const candidate = fenced?.[1]?.trim() ?? trimmed
  const start = candidate.indexOf('{')
  const end = candidate.lastIndexOf('}')
  if (start === -1 || end === -1 || end <= start) return candidate
  return candidate.slice(start, end + 1)
}

function contentTypeForPath(filePath: string) {
  const ext = path.extname(filePath).toLowerCase()
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg'
  if (ext === '.webp') return 'image/webp'
  return 'image/png'
}
