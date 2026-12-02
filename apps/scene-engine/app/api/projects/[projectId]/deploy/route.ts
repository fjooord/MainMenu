import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { promisify } from 'node:util'
import { Data, Effect, Schema } from 'effect'
import { NextResponse } from 'next/server'
import { createProjectPaths, resolveProjectRootDescriptor } from '@/lib/project-paths'
import { ServerConfig } from '@/server/config'
import { badRequest, fsTry, notFound, RouteFailure, routeParams } from '@/server/errors'
import { runRoute } from '@/server/runtime'

const execFileAsync = promisify(execFile)
const GIT_TIMEOUT_MS = 120_000
const GIT_MAX_BUFFER = 1024 * 1024 * 8

const DeployMarker = Schema.Struct({
  version: Schema.mutableKey(Schema.Literal(1)),
  projectId: Schema.mutableKey(Schema.String),
  sequence: Schema.mutableKey(Schema.Number),
  deployedAt: Schema.mutableKey(Schema.String),
  source: Schema.mutableKey(Schema.Literal("scene-engine")),
  note: Schema.mutableKey(Schema.String)
})
type DeployMarker = typeof DeployMarker.Type

// Only the sequence of an earlier marker matters; a marker without one counts as 0.
const PreviousMarker = Schema.fromJsonString(Schema.Struct({ sequence: Schema.optionalKey(Schema.Number) }))

// The deploy request's optional commit message.
const DeployBody = Schema.Struct({ message: Schema.optionalKey(Schema.Unknown) })

/** A git command failed. `message` is git's stderr, stdout or error text. */
class GitError extends Data.TaggedError('GitError')<{ readonly args: ReadonlyArray<string>; readonly message: string }> {}

function isLocalHost(hostHeader: string | null) {
  if (!hostHeader) return false
  const host = hostHeader.startsWith('[')
    ? hostHeader.slice(1, hostHeader.indexOf(']') > 0 ? hostHeader.indexOf(']') : undefined)
    : hostHeader.split(':')[0]
  return host === 'localhost' || host === '127.0.0.1' || host === '::1'
}

function errorMessage(err: unknown) {
  if (err && typeof err === 'object') {
    const candidate = err as { stderr?: unknown; stdout?: unknown; message?: unknown }
    const stderr = typeof candidate.stderr === 'string' ? candidate.stderr.trim() : ''
    const stdout = typeof candidate.stdout === 'string' ? candidate.stdout.trim() : ''
    const message = typeof candidate.message === 'string' ? candidate.message.trim() : ''
    return stderr || stdout || message || 'Deploy failed'
  }
  return 'Deploy failed'
}

const git = (root: string, args: string[]) =>
  Effect.tryPromise({
    try: () => execFileAsync('git', ['-C', root, ...args], { timeout: GIT_TIMEOUT_MS, maxBuffer: GIT_MAX_BUFFER }),
    catch: (cause) => new GitError({ args, message: errorMessage(cause) }),
  }).pipe(Effect.map(({ stdout }) => stdout.trim()))

function safeCommitMessage(projectId: string, requested: unknown, deployedAt: string) {
  if (typeof requested === 'string') {
    const trimmed = requested.trim().replace(/\s+/g, ' ')
    if (trimmed) return trimmed.slice(0, 120)
  }
  return `deploy: ${projectId} ${deployedAt.replace(/\.\d{3}Z$/, 'Z')}`
}

const readPreviousSequence = (markerFile: string) =>
  Effect.gen(function* () {
    if (!existsSync(markerFile)) return 0
    const text = yield* fsTry('read', markerFile, () => readFile(markerFile, 'utf-8'))
    const previous = yield* Schema.decodeUnknownEffect(PreviousMarker)(text)
    return previous.sequence ?? 0
  }).pipe(Effect.orElseSucceed(() => 0))

const writeDeployMarker = (root: string, projectId: string) =>
  Effect.gen(function* () {
    const markerDir = path.join(root, 'ProjectSettings')
    const markerFile = path.join(markerDir, 'deployment.json')
    const sequence = (yield* readPreviousSequence(markerFile)) + 1
    const deployedAt = new Date().toISOString()
    const marker: DeployMarker = {
      version: 1,
      projectId,
      sequence,
      deployedAt,
      source: 'scene-engine',
      note: 'Updated by the Scene Engine deploy action to trigger GitHub/Railway deployment.',
    }
    yield* fsTry('mkdir', markerDir, () => mkdir(markerDir, { recursive: true }))
    yield* fsTry('write', markerFile, () => writeFile(markerFile, `${JSON.stringify(marker, null, 2)}\n`))
    return { marker, markerPath: path.relative(root, markerFile) }
  })

const hasUpstream = (root: string) =>
  git(root, ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}']).pipe(
    Effect.as(true),
    Effect.orElseSucceed(() => false),
  )

// The request body: a JSON object, or {} when there is none or it is not JSON.
const readBody = (req: Request) =>
  Effect.tryPromise(() => req.json()).pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(DeployBody)),
    Effect.orElseSucceed((): typeof DeployBody.Type => ({})),
  )

const deploy = (projectRoot: string, projectId: string, requestedMessage: unknown) =>
  Effect.gen(function* () {
    const gitRoot = path.resolve(yield* git(projectRoot, ['rev-parse', '--show-toplevel']))
    if (gitRoot !== projectRoot) {
      return yield* badRequest(`Project root is not its own git repository: ${projectRoot}`)
    }
    const branch = yield* git(projectRoot, ['branch', '--show-current'])
    if (!branch) return yield* badRequest('Project repository is in detached HEAD state.')

    const { marker, markerPath } = yield* writeDeployMarker(projectRoot, projectId)
    const message = safeCommitMessage(projectId, requestedMessage, marker.deployedAt)

    yield* git(projectRoot, ['add', '-A'])
    // `git diff --cached --quiet` exits 0 when nothing is staged and 1 when changes are staged.
    const nothingStaged = yield* git(projectRoot, ['diff', '--cached', '--quiet']).pipe(
      Effect.as(true),
      Effect.orElseSucceed(() => false),
    )
    if (nothingStaged) {
      return NextResponse.json({
        ok: true,
        projectId,
        branch,
        marker,
        markerPath,
        committed: false,
        pushed: false,
        message: 'No changes to deploy.',
      })
    }

    yield* git(projectRoot, ['commit', '-m', message])
    const commit = yield* git(projectRoot, ['rev-parse', 'HEAD'])
    if (yield* hasUpstream(projectRoot)) {
      yield* git(projectRoot, ['push'])
    } else {
      yield* git(projectRoot, ['push', '-u', 'origin', branch])
    }

    return NextResponse.json({
      ok: true,
      projectId,
      branch,
      commit,
      shortCommit: commit.slice(0, 7),
      marker,
      markerPath,
      committed: true,
      pushed: true,
      message,
    })
  })

export function POST(req: Request, { params }: { params: Promise<{ projectId: string }> }) {
  return runRoute(
    Effect.gen(function* () {
      const config = yield* ServerConfig
      if (!config.allowRemoteDeploy && !isLocalHost(req.headers.get('host'))) {
        return yield* new RouteFailure({ status: 403, error: 'Deploy is only available from localhost.' })
      }

      const { projectId } = yield* routeParams(params)
      const descriptor = resolveProjectRootDescriptor(projectId)
      if (!descriptor) return yield* notFound(`Project not found: ${projectId}`)

      const projectPaths = createProjectPaths(descriptor)
      const body = yield* readBody(req)
      return yield* deploy(path.resolve(projectPaths.root), projectId, body.message).pipe(
        Effect.catchTag('GitError', (error) => Effect.fail(new RouteFailure({ status: 500, error: error.message }))),
        Effect.catchTag('FileError', (error) => Effect.fail(new RouteFailure({ status: 500, error: errorMessage(error.cause) }))),
      )
    }),
  )
}
