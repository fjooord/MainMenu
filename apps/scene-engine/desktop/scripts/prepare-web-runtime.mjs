// Lays out the desktop app's runtime in desktop/dist-web: runtime/server.mjs
// (the API and app server, bundled by vite.server.config.mts), runtime/web
// (the single-page app, from vite build), the workspace seed and a manifest.
// Run it after `vite build` and `vite build -c vite.server.config.mts`.
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const projectRoot = path.resolve(__dirname, '../..')
const webDir = path.join(projectRoot, 'dist')
const outputRoot = path.join(projectRoot, 'desktop/dist-web')
const runtimeDir = path.join(outputRoot, 'runtime')
const serverBundle = path.join(runtimeDir, 'server.mjs')
const seedDir = path.join(outputRoot, 'seed')

async function assertFile(file, message) {
  const stat = await fs.stat(file).catch(() => null)
  if (!stat?.isFile()) throw new Error(message)
}

await assertFile(path.join(webDir, 'index.html'), 'The app build is missing. Run `vite build` first.')
await assertFile(serverBundle, 'The server bundle is missing. Run `vite build -c vite.server.config.mts` first.')

await fs.rm(path.join(runtimeDir, 'web'), { recursive: true, force: true })
await fs.rm(seedDir, { recursive: true, force: true })
// public/ holds the project payloads in dev; the packaged app reads its workspace instead.
await fs.cp(webDir, path.join(runtimeDir, 'web'), {
  recursive: true,
  filter: (source) => !['assets', 'modules', 'fonts', 'projects'].some((name) => source === path.join(webDir, name)),
})
await fs.mkdir(seedDir, { recursive: true })
await fs.copyFile(
  path.join(projectRoot, 'workspace.catalog.example.json'),
  path.join(seedDir, 'workspace.catalog.example.json'),
)

const packageJson = JSON.parse(await fs.readFile(path.join(projectRoot, 'package.json'), 'utf-8'))
await fs.writeFile(
  path.join(outputRoot, 'manifest.json'),
  JSON.stringify(
    {
      productName: packageJson.productName,
      version: packageJson.version,
      generatedAt: new Date().toISOString(),
      runtime: 'server.mjs with the single-page app in web/',
      writableSeedDirectories: [],
      workspaceCatalog: 'workspace/workspace.catalog.json',
    },
    null,
    2,
  ) + '\n',
  'utf-8',
)

console.log(`Prepared the desktop runtime at ${path.relative(projectRoot, outputRoot)}`)
