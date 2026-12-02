import { Effect } from 'effect'
import { NextResponse } from 'next/server'
import JSZip from 'jszip'
import { readFile, readdir, stat } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { loadProject } from '@/lib/scenes'
import { discoverProjectFontAssetsEffect } from '@/lib/font-discovery'
import { collectExportGraph, moduleDirectoryForEntry } from '@/lib/export-reachability'
import { isSceneId, resolveProjectPaths, type ProjectPaths } from '@/lib/project-paths'
import { badRequest, FileError, fsTry, notFound, RouteFailure } from '@/server/errors'
import { parseChecked } from '@/server/json'
import { runRoute } from '@/server/runtime'
import { AssetContainer, ModuleEntry, type ProjectManifest } from '@/types/scene'
import { Schema } from 'effect'

const LEGACY_PUBLIC_PATH_REWRITES = new Map<string, string>([
  ['/generation/inputs/extras/test-fire.mp4', '/assets/video/test-fire.mp4'],
])

const PUBLIC_FILE_REFERENCE_RE = /\/(?:assets|fonts)\/[^"'()\s<>]+/g

function isTextRewriteCandidate(absPath: string): boolean {
  return ['.css', '.html', '.js', '.json', '.mjs', '.svg', '.txt'].includes(path.extname(absPath))
}

function rewriteStandaloneTextAsset(text: string): string {
  let next = text
  for (const [from, to] of LEGACY_PUBLIC_PATH_REWRITES) {
    next = next.split(from).join(to)
  }
  return next
}

interface ZipCopyOptions {
  rewriteText?: boolean
  manifest?: Map<string, number>
}

const addFileToZip = (zip: JSZip, absPath: string, zipPath: string, options: ZipCopyOptions = {}) =>
  Effect.gen(function* () {
    if (options.rewriteText && isTextRewriteCandidate(absPath)) {
      const text = rewriteStandaloneTextAsset(yield* fsTry('read', absPath, () => readFile(absPath, 'utf-8')))
      zip.file(zipPath, text)
      options.manifest?.set(zipPath, Buffer.byteLength(text))
      return
    }
    const buf = yield* fsTry('read', absPath, () => readFile(absPath))
    zip.file(zipPath, buf)
    options.manifest?.set(zipPath, buf.byteLength)
  })

const addDirToZip = (
  zip: JSZip,
  absDir: string,
  zipDir: string,
  options: ZipCopyOptions = {},
): Effect.Effect<void, FileError> =>
  Effect.gen(function* () {
    const entries = yield* fsTry('readdir', absDir, () => readdir(absDir, { withFileTypes: true }))
    for (const entry of entries) {
      const childAbs = path.join(absDir, entry.name)
      const childZip = zipDir ? `${zipDir}/${entry.name}` : entry.name
      if (entry.isDirectory()) {
        yield* addDirToZip(zip, childAbs, childZip, options)
      } else if (entry.isFile()) {
        yield* addFileToZip(zip, childAbs, childZip, options)
      }
    }
  })

function rewriteAbsoluteToRelative(text: string): string {
  return text.replace(/(["'(])\/(assets|modules|fonts)\//g, '$1./$2/')
}

function rewriteRegistryPaths(raw: string): string {
  const reg = JSON.parse(raw) as Record<string, { file?: string; path?: string }>
  for (const entry of Object.values(reg)) {
    if (typeof entry.file === 'string' && entry.file.startsWith('/')) {
      entry.file = '.' + entry.file
    }
    if (typeof entry.path === 'string' && entry.path.startsWith('/')) {
      entry.path = '.' + entry.path
    }
  }
  return JSON.stringify(reg, null, 2)
}

function rewriteRegistryObject(registry: Record<string, { file?: string; path?: string }>): string {
  return rewriteRegistryPaths(JSON.stringify(registry, null, 2))
}

function normalizePublicReference(value: string): string {
  return LEGACY_PUBLIC_PATH_REWRITES.get(value) ?? value
}

function collectPublicReferences(value: unknown, refs: Set<string>) {
  if (typeof value === 'string') {
    const normalized = normalizePublicReference(value)
    PUBLIC_FILE_REFERENCE_RE.lastIndex = 0
    for (const match of normalized.matchAll(PUBLIC_FILE_REFERENCE_RE)) refs.add(normalizePublicReference(match[0]))
    PUBLIC_FILE_REFERENCE_RE.lastIndex = 0
    return
  }
  if (Array.isArray(value)) {
    for (const item of value) collectPublicReferences(item, refs)
    return
  }
  if (value && typeof value === 'object') {
    for (const item of Object.values(value)) collectPublicReferences(item, refs)
  }
}


function publicFilePath(webPath: string): string {
  return webPath
    .replace(/^\//, '')
    .split('/')
    .map((part) => decodeURIComponent(part))
    .join('/')
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function exportedPublicHref(webPath: string | undefined, assetPrefix: string): string | null {
  if (!webPath?.startsWith('/assets/')) return null
  return `${assetPrefix}${webPath.replace(/^\//, '')}`
}

function scriptString(value: string): string {
  return JSON.stringify(value).replace(/</g, '\\u003c')
}

function findSceneCss(projectPaths: ProjectPaths, sceneId: string): string | null {
  const sceneDir = projectPaths.sceneDir(sceneId)
  for (const name of ['page.css', 'scene.css']) {
    const abs = path.join(sceneDir, name)
    if (existsSync(abs)) return abs
  }
  return null
}

function renderPageHtml(input: {
  project: ProjectManifest
  sceneId: string
  sceneName?: string | undefined
  scriptSrc: string
  assetPrefix: string
  faviconHref: string | null
  hasSceneCss: boolean
  sceneCssHref: string
}): string {
  const title = escapeHtml(input.project.web?.title ?? input.sceneName ?? input.project.name)
  const cssLink = input.hasSceneCss ? `  <link rel="stylesheet" href="${escapeHtml(input.sceneCssHref)}" />\n` : ''
  const faviconLink = input.faviconHref
    ? `  <link rel="icon" href="${escapeHtml(input.faviconHref)}" />`
    : '  <link rel="icon" href="data:," />'
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${title}</title>
  <style>
    @font-face {
      font-family: 'FolkPro';
      src: url('/fonts/FolkPro%20_Family/A-OTF-FolkPro-Regular.woff2') format('woff2');
      font-weight: 400;
      font-style: normal;
      font-display: swap;
    }
    @font-face {
      font-family: 'FolkPro';
      src: url('/fonts/FolkPro%20_Family/A-OTF-FolkPro-Medium.woff2') format('woff2');
      font-weight: 500;
      font-style: normal;
      font-display: swap;
    }
    @font-face {
      font-family: 'FolkPro';
      src: url('/fonts/FolkPro%20_Family/A-OTF-FolkPro-Bold.woff2') format('woff2');
      font-weight: 700;
      font-style: normal;
      font-display: swap;
    }
    @font-face {
      font-family: 'FolkPro';
      src: url('/fonts/FolkPro%20_Family/A-OTF-FolkPro-Heavy.woff2') format('woff2');
      font-weight: 900;
      font-style: normal;
      font-display: swap;
    }
    </style>
${faviconLink}
  <style>
    html, body { margin: 0; padding: 0; height: 100%; }
    body { background: #000; overflow: hidden; font-family: 'FolkPro', sans-serif; }
    #stage-wrap {
      position: fixed;
      inset: 0;
      display: grid;
      place-items: center;
      overflow: hidden;
    }
    #stage {
      width: 1440px;
      height: 1080px;
      position: relative;
      background: #000;
      transform-origin: center center;
      overflow: hidden;
    }
  </style>
${cssLink}</head>
<body>
  <div id="stage-wrap"><div id="stage"></div></div>
  <script>
    window.MELEE_INITIAL_SCENE = ${scriptString(input.sceneId)};
    window.MELEE_NAVIGATION_MODE = 'spa';
  </script>
  <script type="module" src="${escapeHtml(input.scriptSrc)}"></script>
</body>
</html>
`
}

const addScenePageToZip = (input: {
  zip: JSZip
  projectPaths: ProjectPaths
  project: ProjectManifest
  sceneId: string
  sceneName?: string | undefined
  routeDir: string
  manifest?: Map<string, number>
}) =>
  Effect.gen(function* () {
  const { zip, projectPaths, project, sceneId, sceneName, routeDir, manifest } = input
  const cssAbs = findSceneCss(projectPaths, sceneId)
  // Use absolute paths so pages served at /sceneId (no trailing slash) resolve correctly
  const assetPrefix = '/'
  const faviconHref = exportedPublicHref(project.web?.favicon, assetPrefix)
  // scene.css is at /<sceneId>/scene.css for scene pages, /scene.css for entry at root
  const sceneCssHref = routeDir ? `/${routeDir}scene.css` : '/scene.css'
  if (cssAbs) {
    const cssBuf = yield* fsTry('read', cssAbs, () => readFile(cssAbs))
    const sceneCssZipPath = `${routeDir}scene.css`
    zip.file(sceneCssZipPath, cssBuf)
    manifest?.set(sceneCssZipPath, cssBuf.byteLength)
  }
  zip.file(
    `${routeDir}index.html`,
    renderPageHtml({
      project,
      sceneId,
      sceneName,
      scriptSrc: '/boot.js',
      assetPrefix,
      faviconHref,
      hasSceneCss: Boolean(cssAbs),
      sceneCssHref,
    }),
  )
  })

const copyRendererToZip = (zip: JSZip, absDir: string, zipDir: string): Effect.Effect<void, FileError> =>
  Effect.gen(function* () {
    const entries = yield* fsTry('readdir', absDir, () => readdir(absDir, { withFileTypes: true }))
    for (const entry of entries) {
      const childAbs = path.join(absDir, entry.name)
      const childZip = `${zipDir}/${entry.name}`
      if (entry.isDirectory()) {
        yield* copyRendererToZip(zip, childAbs, childZip)
      } else if (entry.isFile()) {
        const text = yield* fsTry('read', childAbs, () => readFile(childAbs, 'utf-8'))
        zip.file(childZip, rewriteAbsoluteToRelative(text))
      }
    }
  })

const readRegistry = <S extends Schema.Codec<unknown, unknown>>(schema: S, file: string) =>
  Effect.gen(function* () {
    const text = existsSync(file) ? yield* fsTry('read', file, () => readFile(file, 'utf-8')) : '{}'
    return yield* parseChecked(schema, text).pipe(
      Effect.mapError((error) => new RouteFailure({ status: 500, error: `${file}: ${error.message}` })),
    )
  })

export function POST(req: Request) {
  return runRoute(exportProject(req), { fallback: 'Export failed' })
}

const exportProject = (req: Request) =>
  Effect.gen(function* () {
    const selectedProjectId = new URL(req.url).searchParams.get('project')
    const project = loadProject(selectedProjectId)
    const selectedProjectPaths = resolveProjectPaths(selectedProjectId)
    if (!project) return yield* badRequest('project.json not found')
    if (!selectedProjectPaths) return yield* notFound('Project not found')
    if (!project.scenes.some((scene) => scene.id === project.entry)) {
      return yield* badRequest(`project.entry '${project.entry}' is not listed in project.scenes`)
    }
    const activeSceneRefs = project.scenes.filter((scene) => scene.active !== false && scene.export !== false)
    if (!activeSceneRefs.some((scene) => scene.id === project.entry)) {
      return yield* badRequest(`project.entry '${project.entry}' is not active for export`)
    }
    const badScene = activeSceneRefs.find((scene) => !isSceneId(scene.id))
    if (badScene) return yield* new RouteFailure({ status: 500, error: `Invalid scene id: ${badScene.id}` })

    const zip = new JSZip()
    const manifest = new Map<string, number>()
    const appRoot = process.cwd()
    const assetsReg = yield* readRegistry(
      Schema.Record(Schema.String, AssetContainer),
      selectedProjectPaths.assetRegistryFile,
    )
    const modulesReg = yield* readRegistry(
      Schema.Record(Schema.String, ModuleEntry),
      selectedProjectPaths.moduleRegistryFile,
    )
    const discoveredFonts = yield* discoverProjectFontAssetsEffect(project.id, { urlMode: 'logical' })
    const exportedProject: ProjectManifest = { ...project, scenes: activeSceneRefs }
    const graph = yield* collectExportGraph({
      projectPaths: selectedProjectPaths,
      project: exportedProject,
      assetsRegistry: assetsReg,
      modulesRegistry: modulesReg,
      fontsRegistry: discoveredFonts,
    })

    zip.file('project.json', JSON.stringify(exportedProject, null, 2) + '\n')

    const sceneNames = new Map<string, string | undefined>()
    for (const sceneFile of graph.scenes) {
      const sceneJsonPath = `scenes/${sceneFile.id}/scene.json`
      zip.file(sceneJsonPath, sceneFile.raw)
      manifest.set(sceneJsonPath, Buffer.byteLength(sceneFile.raw))
      sceneNames.set(sceneFile.id, sceneFile.name)
    }

    yield* copyRendererToZip(zip, path.join(appRoot, 'app/_engine/renderer'), 'renderer')

    const exportDir = path.join(appRoot, 'app/_engine/export')
    zip.file('boot.js', yield* fsTry('read', exportDir, () => readFile(path.join(exportDir, 'boot.js'))))
    zip.file('Makefile', yield* fsTry('read', exportDir, () => readFile(path.join(exportDir, 'Makefile'), 'utf-8')))
    zip.file('server.mjs', yield* fsTry('read', exportDir, () => readFile(path.join(exportDir, 'server.mjs'), 'utf-8')))

    yield* addScenePageToZip({
      zip,
      projectPaths: selectedProjectPaths,
      project: exportedProject,
      sceneId: exportedProject.entry,
      sceneName: sceneNames.get(exportedProject.entry),
      routeDir: '',
      manifest,
    })
    for (const ref of exportedProject.scenes) {
      yield* addScenePageToZip({
        zip,
        projectPaths: selectedProjectPaths,
        project: exportedProject,
        sceneId: ref.id,
        sceneName: sceneNames.get(ref.id),
        routeDir: `${ref.id}/`,
        manifest,
      })
    }

    zip.file('assets/registry.json', rewriteRegistryObject(graph.assetsRegistry))
    zip.file('fonts/registry.json', rewriteRegistryObject(graph.fontsRegistry))
    const copiedAssetDirs = new Set<string>()
    for (const entry of Object.values(graph.assetsRegistry)) {
      if (!entry.file?.startsWith('/')) continue
      const stripped = publicFilePath(entry.file)
      const containingDir = path.posix.dirname(stripped)
      if (containingDir.startsWith('assets/audio/')) {
        if (copiedAssetDirs.has(containingDir)) continue
        copiedAssetDirs.add(containingDir)
        const sourceDir = selectedProjectPaths.resolveLogicalFile(`/${containingDir}`)
        if (sourceDir) yield* addDirToZip(zip, sourceDir, containingDir, { rewriteText: true, manifest })
      } else {
        const sourceFile = selectedProjectPaths.resolveLogicalFile(entry.file)
        if (sourceFile) yield* addFileToZip(zip, sourceFile, stripped, { rewriteText: true, manifest })
      }
    }

    zip.file('modules/registry.json', rewriteRegistryObject(graph.modulesRegistry))
    const copiedModuleDirs = new Set<string>()
    for (const entry of Object.values(graph.modulesRegistry)) {
      const containingDir = moduleDirectoryForEntry(entry)
      if (!containingDir) continue
      if (copiedModuleDirs.has(containingDir)) continue
      copiedModuleDirs.add(containingDir)
      const moduleDir = selectedProjectPaths.resolveLogicalFile(`/${containingDir}`)
      if (moduleDir) yield* addDirToZip(zip, moduleDir, containingDir, { rewriteText: true, manifest })
    }

    for (const entry of Object.values(graph.fontsRegistry)) {
      if (!entry.file?.startsWith('/')) continue
      const stripped = publicFilePath(entry.file)
      const sourceFile = selectedProjectPaths.resolveLogicalFile(entry.file)
      if (sourceFile) yield* addFileToZip(zip, sourceFile, stripped, { rewriteText: true, manifest })
    }

    for (const ref of graph.publicFiles) {
      const stripped = publicFilePath(ref)
      const abs = selectedProjectPaths.resolveLogicalFile(ref)
      if (!abs || !existsSync(abs)) continue
      const info = yield* fsTry('stat', abs, () => stat(abs))
      if (info.isDirectory()) {
        yield* addDirToZip(zip, abs, stripped, { rewriteText: true, manifest })
      } else if (info.isFile()) {
        yield* addFileToZip(zip, abs, stripped, { rewriteText: true, manifest })
      }
    }

    for (const sceneFile of graph.scenes) {
      const sceneAssetPaths: { path: string; bytes: number }[] = []
      const seen = new Set<string>()
      const add = (p: string, b: number) => { if (!seen.has(p)) { seen.add(p); sceneAssetPaths.push({ path: p, bytes: b }) } }

      const sceneJsonPath = `scenes/${sceneFile.id}/scene.json`
      const sceneJsonBytes = manifest.get(sceneJsonPath)
      if (sceneJsonBytes !== undefined) add(sceneJsonPath, sceneJsonBytes)

      for (const moduleId of sceneFile.referencedModuleIds ?? []) {
        const entry = graph.modulesRegistry[moduleId]
        if (!entry) continue
        const dir = moduleDirectoryForEntry(entry)
        if (!dir) continue
        for (const [mp, mb] of manifest.entries()) {
          if (mp.startsWith(dir + '/') || mp === dir) add(mp, mb)
        }
      }

      for (const assetId of sceneFile.referencedAssetIds ?? []) {
        const entry = graph.assetsRegistry[assetId]
        if (!entry?.file?.startsWith('/')) continue
        const stripped = publicFilePath(entry.file)
        const containingDir = path.posix.dirname(stripped)
        if (containingDir.startsWith('assets/audio/')) {
          for (const [mp, mb] of manifest.entries()) {
            if (mp.startsWith(containingDir + '/')) add(mp, mb)
          }
        } else {
          const bytes = manifest.get(stripped)
          if (bytes !== undefined) add(stripped, bytes)
        }
      }

      for (const family of sceneFile.referencedFontFamilies ?? []) {
        for (const [, fontEntry] of Object.entries(graph.fontsRegistry)) {
          if (fontEntry.family !== family) continue
          if (!fontEntry.file?.startsWith('/')) continue
          const stripped = publicFilePath(fontEntry.file)
          const bytes = manifest.get(stripped)
          if (bytes !== undefined) add(stripped, bytes)
        }
      }

      for (const file of sceneFile.referencedPublicFiles ?? []) {
        const stripped = publicFilePath(file)
        for (const [mp, mb] of manifest.entries()) {
          if (mp === stripped || mp.startsWith(stripped + '/')) add(mp, mb)
        }
      }

      sceneAssetPaths.sort((a, b) => a.path.localeCompare(b.path))
      zip.file(`scenes/${sceneFile.id}/assets.json`, JSON.stringify({ version: 1, files: sceneAssetPaths }, null, 2) + '\n')
    }

    const prefetchFiles = Array.from(manifest.entries()).map(([p, bytes]) => ({ path: p, bytes }))
    zip.file('prefetch-manifest.json', JSON.stringify({ version: 1, files: prefetchFiles }, null, 2) + '\n')

    zip.file('export-graph.json', JSON.stringify({
      projectId: graph.projectId,
      activeSceneIds: graph.activeSceneIds,
      assetIds: graph.assetIds,
      moduleIds: graph.moduleIds,
      fontIds: graph.fontIds,
      publicFiles: graph.publicFiles,
      warnings: graph.warnings,
      excludedAssetIds: graph.excludedAssetIds,
      excludedModuleIds: graph.excludedModuleIds,
      excludedFontIds: graph.excludedFontIds,
    }, null, 2) + '\n')

    const buf = yield* Effect.tryPromise({
      try: () => zip.generateAsync({ type: 'nodebuffer' }),
      catch: (cause) => new RouteFailure({ status: 500, error: cause instanceof Error ? cause.message : 'Export failed' }),
    })

    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="${project.id}.zip"`,
      },
    })
  })
