/**
 * The Electron main process: one Effect program run by one ManagedRuntime.
 * The runtime holds MainEnv (env.mts). IPC handlers, the window's events and
 * before-quit run their Effects through it.
 */
import { app, BrowserWindow, ipcMain, Menu, shell } from 'electron'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { Cause, Data, Effect, ManagedRuntime, Option, Schema } from 'effect'
import type { MainMenuAppInfo, MainMenuCommand } from '../types/main-menu.js'
import { MainEnv, type MainEnvShape } from './env.mjs'
import { ipcRunner, registerIpcHandlers } from './ipc.mjs'
import { createPiAgentService, type PiAgentService } from './pi-agent/service.mjs'
import {
  createDevelopmentRuntime,
  createPackagedRuntime,
  type RuntimeController,
} from './renderer-runtime.mjs'

const PRODUCT_NAME = 'Main Menu'

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')
app.setName(PRODUCT_NAME)

/** Electron did not become ready. */
class AppNotReady extends Data.TaggedError('AppNotReady')<{ readonly message: string; readonly cause: unknown }> {}

/** The window could not load the renderer URL. */
class WindowLoadFailed extends Data.TaggedError('WindowLoadFailed')<{
  readonly url: string
  readonly message: string
  readonly cause: unknown
}> {}

const runtime = ManagedRuntime.make(MainEnv.layer)

/** The one way main runs an Effect outside the boot program. A failure is logged. */
function run<E>(effect: Effect.Effect<void, E, MainEnv>): void {
  void runtime.runPromiseExit(effect).then((exit) => {
    if (exit._tag === 'Failure') console.error(`[${PRODUCT_NAME}]`, Cause.pretty(exit.cause))
  })
}

let mainWindow: BrowserWindow | null = null
let renderer: RuntimeController | null = null
let piAgentService: PiAgentService | null = null

const appRoot = path.resolve(import.meta.dirname, '../../..')
const preloadPath = path.join(import.meta.dirname, '../preload/index.js')

const PackageJson = Schema.fromJsonString(Schema.Struct({ version: Schema.optional(Schema.String) }))

const packageVersion = Effect.try(() => readFileSync(path.join(appRoot, 'package.json'), 'utf-8')).pipe(
  Effect.map((text) => Option.flatMap(Schema.decodeUnknownOption(PackageJson)(text), (pkg) => Option.fromNullishOr(pkg.version))),
  Effect.map(Option.getOrElse(() => app.getVersion())),
  Effect.orElseSucceed(() => app.getVersion()),
)

function sendRendererCommand(command: MainMenuCommand) {
  mainWindow?.webContents.send('main-menu:command', { command })
}

const agentService = (env: MainEnvShape) => Effect.sync(() => {
  if (piAgentService) return piAgentService
  piAgentService = createPiAgentService({
    appRoot,
    piCodingAgentDir: env.piCodingAgentDir,
    workspaceCatalog: env.workspaceCatalog,
    sessionRoot: () => path.join(app.getPath('userData'), 'pi-agent-sessions'),
    packagedWorkspacePath: () => (app.isPackaged ? renderer?.workspacePath ?? null : null),
    publish: (event) => {
      mainWindow?.webContents.send('main-menu:agent:event', event)
    },
  })
  return piAgentService
})

const appInfo = (version: string) =>
  Effect.sync(
    (): MainMenuAppInfo => ({
      productName: PRODUCT_NAME,
      version,
      platform: process.platform,
      packaged: app.isPackaged,
      workspacePath: renderer?.workspacePath ?? null,
      rendererUrl: renderer?.url ?? '',
    }),
  )

function buildApplicationMenu(sendRendererCommand: (command: MainMenuCommand) => void) {
  const template: Electron.MenuItemConstructorOptions[] = [
    {
      label: PRODUCT_NAME,
      submenu: [
        { role: 'about', label: `About ${PRODUCT_NAME}` },
        { type: 'separator' },
        { label: 'Settings...', accelerator: 'CmdOrCtrl+,', enabled: false },
        { type: 'separator' },
        { role: 'services' },
        { type: 'separator' },
        { role: 'hide', label: `Hide ${PRODUCT_NAME}` },
        { role: 'hideOthers' },
        { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit', label: `Quit ${PRODUCT_NAME}` },
      ],
    },
    {
      label: 'File',
      submenu: [
        {
          label: 'Save Scene',
          accelerator: 'CmdOrCtrl+S',
          click: () => sendRendererCommand('save-scene'),
        },
        {
          label: 'Export Project...',
          accelerator: 'CmdOrCtrl+E',
          click: () => sendRendererCommand('export-project'),
        },
        {
          label: 'Deploy Project...',
          accelerator: 'CmdOrCtrl+Shift+D',
          click: () => sendRendererCommand('deploy-project'),
        },
        { type: 'separator' },
        {
          label: 'Open Project Page',
          accelerator: 'CmdOrCtrl+Shift+P',
          click: () => sendRendererCommand('open-project'),
        },
        { type: 'separator' },
        { role: 'close', label: 'Close Window' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    {
      label: 'Window',
      submenu: [{ role: 'minimize' }, { role: 'zoom' }],
    },
  ]

  return Menu.buildFromTemplate(template)
}

const createMainWindow = Effect.fn('createMainWindow')(function* (url: string) {
  const window = new BrowserWindow({
    title: PRODUCT_NAME,
    width: 1440,
    height: 960,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#111111',
    show: false,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
    },
  })
  mainWindow = window

  window.once('ready-to-show', () => {
    window.show()
  })

  window.on('closed', () => {
    if (mainWindow === window) mainWindow = null
  })

  window.on('page-title-updated', (event) => {
    event.preventDefault()
    window.setTitle(PRODUCT_NAME)
  })

  window.webContents.setWindowOpenHandler(({ url: target }) => {
    void shell.openExternal(target)
    return { action: 'deny' }
  })

  yield* Effect.tryPromise({
    try: () => window.loadURL(url),
    catch: (cause) =>
      new WindowLoadFailed({ url, message: `Unable to load ${url}: ${cause instanceof Error ? cause.message : String(cause)}`, cause }),
  })
})

const shutdown = Effect.gen(function* () {
  if (piAgentService) yield* piAgentService.dispose
  if (renderer) yield* renderer.stop
})

const boot = Effect.gen(function* () {
  const env = yield* MainEnv
  const version = yield* packageVersion
  app.setName(PRODUCT_NAME)
  app.setAboutPanelOptions({ applicationName: PRODUCT_NAME, applicationVersion: version })
  Menu.setApplicationMenu(buildApplicationMenu(sendRendererCommand))

  registerIpcHandlers(ipcMain, { appInfo: appInfo(version), agent: agentService(env) }, ipcRunner((effect) => runtime.runPromiseExit(effect)))

  const controller = app.isPackaged
    ? yield* createPackagedRuntime(env, {
        resourcesPath: process.resourcesPath,
        userData: app.getPath('userData'),
        version: app.getVersion(),
        execPath: process.execPath,
        parentEnv: process.env,
      })
    : createDevelopmentRuntime(env, appRoot)
  renderer = controller
  yield* createMainWindow(controller.url)
  yield* Effect.log(`[${PRODUCT_NAME}] Loaded renderer ${controller.url}`)

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) run(createMainWindow(controller.url))
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('before-quit', () => {
  runtime.runSync(shutdown)
})

const main = Effect.tryPromise({
  try: () => app.whenReady(),
  catch: (cause) => new AppNotReady({ message: 'Electron did not become ready', cause }),
}).pipe(Effect.andThen(boot))

void runtime.runPromiseExit(main).then((exit) => {
  if (exit._tag === 'Success') return
  console.error(`[${PRODUCT_NAME}] Failed to start`, Cause.pretty(exit.cause))
  app.quit()
})
