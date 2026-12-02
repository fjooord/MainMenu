/**
 * Marks <html> with the Electron preload bridge's state, as the old
 * DesktopBridgeProbe did: data-main-menu-bridge is "ok", "unavailable" or
 * "error", and an "ok" bridge adds the product name and the packaged flag.
 */
import type { MainMenuBridge } from '../../desktop/types/main-menu'

export const probeDesktopBridge = (bridge: MainMenuBridge | undefined, root: HTMLElement): void => {
  if (!bridge) {
    root.dataset.mainMenuBridge = 'unavailable'
    return
  }
  bridge.app.getInfo().then(
    (info) => {
      root.dataset.mainMenuBridge = 'ok'
      root.dataset.mainMenuProduct = info.productName
      root.dataset.mainMenuPackaged = String(info.packaged)
    },
    () => {
      root.dataset.mainMenuBridge = 'error'
    },
  )
}
