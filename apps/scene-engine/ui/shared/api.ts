/**
 * The app's one way to its server's API. Every answer is decoded with a
 * Schema where it enters. The queries (ui/queries) and the Commands of each
 * page run these calls; nothing else in the app calls fetch for API data.
 */
import { Context, Effect, Layer, Schema } from 'effect'

/**
 * The API refused or never answered. `status` is the HTTP status, 0 when the
 * request got no answer. `message` is the API's own `error` text when it sent one.
 */
export class ApiError extends Schema.TaggedError<ApiError>()('ApiError', {
  status: Schema.Number,
  message: Schema.String,
}) {}

const ErrorBody = Schema.Struct({ error: Schema.String })
const decodeErrorBody = Schema.decodeUnknownOption(Schema.fromJsonString(ErrorBody))

export type Wire<A> = Schema.Codec<A, unknown>

const messageOf = (cause: unknown) => (cause instanceof Error ? cause.message : String(cause))

/** One request: the body decoded with `schema`, or the ApiError. The fetch stops when the Effect is interrupted. */
const request = <A>(schema: Wire<A>, path: string, init: RequestInit): Effect.Effect<A, ApiError> =>
  Effect.gen(function* () {
    const res = yield* Effect.tryPromise({
      try: (signal) => fetch(path, { cache: 'no-store', ...init, signal }),
      catch: (cause) => new ApiError({ status: 0, message: messageOf(cause) }),
    })
    const text = yield* Effect.tryPromise({
      try: () => res.text(),
      catch: (cause) => new ApiError({ status: 0, message: messageOf(cause) }),
    })
    if (!res.ok) {
      const body = decodeErrorBody(text)
      if (body._tag === 'Some') return yield* new ApiError({ status: res.status, message: body.value.error })
      // The old pages read every answer with res.json() first, so a body that is not JSON showed the parse error's text.
      const parseError = yield* Effect.try({ try: () => JSON.parse(text) as unknown, catch: messageOf }).pipe(Effect.flip, Effect.option)
      return yield* new ApiError({ status: res.status, message: parseError._tag === 'Some' ? parseError.value : `HTTP ${res.status}` })
    }
    return yield* Schema.decodeUnknownEffect(Schema.fromJsonString(schema))(text).pipe(
      Effect.mapError((issue) => new ApiError({ status: res.status, message: `Unexpected answer from ${path}: ${issue.message}` })),
    )
  })

/** The API's calls, each decoded with the Schema of its answer. */
export class SceneApi extends Context.Service<
  SceneApi,
  {
    readonly get: <A>(schema: Wire<A>, path: string) => Effect.Effect<A, ApiError>
    readonly send: <A>(schema: Wire<A>, method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, body?: unknown) => Effect.Effect<A, ApiError>
    /** A multipart or raw body, sent as it is (uploads). */
    readonly sendBody: <A>(schema: Wire<A>, method: 'POST' | 'PUT', path: string, body: BodyInit) => Effect.Effect<A, ApiError>
  }
>()('scene-engine/SceneApi') {
  static readonly layer = Layer.succeed(this, {
    get: (schema, path) => request(schema, path, { headers: { accept: 'application/json' } }),
    send: (schema, method, path, body) =>
      request(schema, path, {
        method,
        headers: { accept: 'application/json', ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }),
    sendBody: (schema, method, path, body) => request(schema, path, { method, headers: { accept: 'application/json' }, body }),
  })
}

/** A path under /api for one project. */
export const projectApi = (projectId: string, rest = '') => `/api/projects/${encodeURIComponent(projectId)}${rest}`
