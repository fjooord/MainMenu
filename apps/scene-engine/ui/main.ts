/**
 * The browser entry: mounts the App on #root with the history Router and
 * provides platform Layers only. In dev it also reports to the machine's
 * DevTools server. The only use of DevTools sits behind
 * `import.meta.env.DEV`, so a production build drops the import and holds
 * no DevTools client.
 */
import './globals.css'
import './extraction-helper.css'
import { Router } from '@effect/ui'
import { DevTools } from '@effect/ui-devtools'
import { BrowserHost, BrowserRouter } from '@effect/ui/html'
import { Effect, Layer } from 'effect'
import { App } from './App'
import { AppRoute } from './routes'
import { probeDesktopBridge } from './shared/desktop-bridge'

// The machine's one DevTools server (`effect-ui-devtools --dispatch` on port 4774) holds the session of every app.
// EFFECT_UI_DEVTOOLS_SERVER points the app at another one, such as a port worker's session proxy.
const DevLive = import.meta.env.DEV
  ? DevTools.layer({ server: import.meta.env.EFFECT_UI_DEVTOOLS_SERVER ?? 'http://127.0.0.1:4774' })
  : Layer.empty

// A lazy page's chunk failed to load, such as after a rebuild replaced it. Only a reload recovers; at most one a minute.
const RELOADED_KEY = 'scene-engine:preload-reload'
window.addEventListener('vite:preloadError', () => {
  try {
    const last = Number(window.sessionStorage.getItem(RELOADED_KEY))
    if (Date.now() - last < 60_000) return
    window.sessionStorage.setItem(RELOADED_KEY, String(Date.now()))
  } catch {
    return
  }
  window.location.reload()
})

probeDesktopBridge(window.mainMenu, document.documentElement)

// The old app kept focus where it was on a navigation and announced none, so the router does neither.
const Main = BrowserHost.mount(App, Router.props(AppRoute), document.getElementById('root')!).pipe(
  Layer.provide([BrowserRouter.layer({ routes: AppRoute, announce: false, focus: false }), DevLive]),
)

Layer.launch(Main).pipe(Effect.runFork)
