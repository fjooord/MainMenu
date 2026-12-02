/**
 * Main's environment, read once at launch through Effect `Config`. Each
 * variable is optional, and an empty or blank value counts as unset.
 */
import { Config, Context, Effect, Layer, Option } from 'effect'

export const DEFAULT_START_PATH = '/editor?project=codecaine&scene=title'
export const DEV_RENDERER_URL = 'http://localhost:3000'

export interface MainEnvShape {
  /** MAIN_MENU_START_PATH: the window's first path on the Next server. */
  readonly startPath: string
  /** MAIN_MENU_RENDERER_URL: a full renderer URL for development. It beats the dev server URL. */
  readonly rendererUrl: string | null
  /** MAIN_MENU_DEV_SERVER_URL: the Next dev server origin for development. */
  readonly devServerUrl: string
  /** PI_CODING_AGENT_DIR: the Pi auth profile folder. */
  readonly piCodingAgentDir: string | null
  /** SCENE_ENGINE_WORKSPACE_CATALOG: the workspace catalog path, absolute or relative to the app root. */
  readonly workspaceCatalog: string | null
}

const optionalString = (name: string) =>
  Config.option(Config.String(name)).pipe(
    Config.map((value) => Option.getOrNull(Option.filter(Option.map(value, (text) => text.trim()), (text) => text !== ''))),
  )

export const MainEnvConfig: Config.Config<MainEnvShape> = Config.all({
  startPath: optionalString('MAIN_MENU_START_PATH'),
  rendererUrl: optionalString('MAIN_MENU_RENDERER_URL'),
  devServerUrl: optionalString('MAIN_MENU_DEV_SERVER_URL'),
  piCodingAgentDir: optionalString('PI_CODING_AGENT_DIR'),
  workspaceCatalog: optionalString('SCENE_ENGINE_WORKSPACE_CATALOG'),
}).pipe(
  Config.map((env) => ({
    ...env,
    startPath: env.startPath ?? DEFAULT_START_PATH,
    devServerUrl: env.devServerUrl ?? DEV_RENDERER_URL,
  })),
)

export class MainEnv extends Context.Service<MainEnv, MainEnvShape>()('scene-engine/desktop/MainEnv') {
  static readonly layer = Layer.effect(this, Effect.gen(function* () {
    return yield* MainEnvConfig
  }))
}
