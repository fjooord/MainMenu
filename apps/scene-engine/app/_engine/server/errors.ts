import { Data, Effect } from 'effect'

/**
 * An expected outcome of a route that is not a success: a bad request, a
 * missing project, a conflict. The route runner turns it into
 * `{ error }` JSON with this status. Its fields are the public body.
 */
export class RouteFailure extends Data.TaggedError('RouteFailure')<{
  readonly status: number
  readonly error: string
}> {}

/** A file system call failed. `message` is the cause's message. */
export class FileError extends Data.TaggedError('FileError')<{
  readonly operation: string
  readonly path: string
  readonly message: string
  readonly cause: unknown
}> {}

const causeMessage = (cause: unknown) => (cause instanceof Error ? cause.message : String(cause))

/** Runs a Promise-returning fs call; a rejection becomes a FileError. */
export const fsTry = <A>(operation: string, path: string, run: () => Promise<A>) =>
  Effect.tryPromise({
    try: run,
    catch: (cause) => new FileError({ operation, path, message: causeMessage(cause), cause }),
  })

/** Runs a synchronous fs call; an exception becomes a FileError. */
export const fsSync = <A>(operation: string, path: string, run: () => A) =>
  Effect.try({
    try: run,
    catch: (cause) => new FileError({ operation, path, message: causeMessage(cause), cause }),
  })

export const badRequest = (error: string) => new RouteFailure({ status: 400, error })
export const notFound = (error: string) => new RouteFailure({ status: 404, error })

/** Reads a route's params. Next resolves them before the handler runs, so this never fails in practice. */
export const routeParams = <P>(params: Promise<P>) =>
  Effect.tryPromise({ try: () => params, catch: () => badRequest('Invalid route parameters') })
