// The server's one runner. Every API route runs its Effect through runRoute,
// and the server libs' sync and Promise facades (kept for the React server
// components) run through runServerSync and runServer. Only this module
// turns an Exit into a Response.
import { Cause, Effect, Exit, Layer, ManagedRuntime } from 'effect'
import { NextResponse } from 'next/server'
import { ServerConfig, WorkspaceEnvLayer } from './config'
import { RouteFailure } from './errors'

export const ServerLayer = Layer.mergeAll(ServerConfig.layer, WorkspaceEnvLayer)

export type ServerServices = Layer.Success<typeof ServerLayer>

const runtime = ManagedRuntime.make(ServerLayer)

export interface RouteOptions {
  /** The `error` text of a 500 when the failure has no message of its own. */
  readonly fallback?: string
}

const failureResponse = (cause: Cause.Cause<unknown>, options: RouteOptions): Response => {
  const error = Cause.squash(cause)
  if (error instanceof RouteFailure) {
    return NextResponse.json({ error: error.error }, { status: error.status })
  }
  console.error('[scene-engine] route failed\n' + Cause.pretty(cause))
  const message = error instanceof Error ? error.message : undefined
  return NextResponse.json({ error: message || options.fallback || 'Internal error' }, { status: 500 })
}

/** Runs a route's Effect and returns its Response, or the failure as `{ error }` JSON. */
export const runRoute = <E>(
  program: Effect.Effect<Response, E, ServerServices>,
  options: RouteOptions = {},
): Promise<Response> =>
  runtime.runPromiseExit(program).then((exit) =>
    Exit.isSuccess(exit) ? exit.value : failureResponse(exit.cause, options),
  )

/** The sync facade of a server lib: runs the Effect now and throws its failure, as the old sync code did. */
export const runServerSync = <A, E>(program: Effect.Effect<A, E, ServerServices>): A => runtime.runSync(program)

/** The Promise facade of a server lib: resolves with the value, rejects with the failure. */
export const runServer = <A, E>(program: Effect.Effect<A, E, ServerServices>): Promise<A> => runtime.runPromise(program)
