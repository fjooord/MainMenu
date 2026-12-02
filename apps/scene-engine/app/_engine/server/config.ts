import { readFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Config, ConfigProvider, Context, Effect, Layer, Option } from 'effect'

export const WORKSPACE_CATALOG_ENV = 'SCENE_ENGINE_WORKSPACE_CATALOG'
export const DEFAULT_WORKSPACE_CATALOG = 'workspace.catalog.json'

/** The server's settings, read once from the environment when the runtime starts. */
export class ServerConfig extends Context.Service<ServerConfig, {
  /** The workspace catalog file, resolved against the working directory. */
  readonly catalogPath: string
  /** SCENE_ENGINE_ALLOW_REMOTE_DEPLOY=1 lets a request from another host deploy. */
  readonly allowRemoteDeploy: boolean
}>()('scene-engine/ServerConfig') {
  static readonly layer = Layer.effect(
    this,
    Effect.gen(function* () {
      const catalog = yield* Config.option(Config.String(WORKSPACE_CATALOG_ENV))
      const deploy = yield* Config.option(Config.String('SCENE_ENGINE_ALLOW_REMOTE_DEPLOY'))
      const configured = Option.getOrElse(Option.map(catalog, (value) => value.trim()), () => '')
      return {
        catalogPath: configured
          ? path.resolve(process.cwd(), configured)
          : path.join(process.cwd(), DEFAULT_WORKSPACE_CATALOG),
        allowRemoteDeploy: Option.getOrUndefined(deploy) === '1',
      }
    }),
  )
}

/**
 * The shared workspace env file: ~/workspace/.env, or the path in
 * WORKSPACE_ENV_FILE. It holds shared API keys (OPENAI_API_KEY, ...).
 */
export const workspaceEnvFile = Effect.gen(function* () {
  const configured = yield* Config.option(Config.String('WORKSPACE_ENV_FILE'))
  const value = Option.getOrElse(Option.map(configured, (v) => v.trim()), () => '')
  if (value) return value.replace(/^~(?=$|[\\/])/, os.homedir())
  return path.join(os.homedir(), 'workspace', '.env')
})

/**
 * Adds the workspace env file as a fallback config source. Real environment
 * variables (and the app's own .env files, which Next loads into the
 * environment) win; the workspace file fills in keys that are still unset.
 * A missing or unreadable file adds nothing.
 */
export const WorkspaceEnvLayer = Layer.unwrap(
  Effect.gen(function* () {
    const file = yield* workspaceEnvFile
    const contents = yield* Effect.try(() => readFileSync(file, 'utf-8')).pipe(Effect.option)
    return Option.match(contents, {
      onNone: () => Layer.empty,
      onSome: (text) => ConfigProvider.layerAdd(ConfigProvider.fromDotEnvContents(text)),
    })
  }),
)
