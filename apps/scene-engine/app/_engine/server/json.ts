import { readFile } from 'node:fs/promises'
import { Effect, Schema } from 'effect'
import { ProjectManifest } from '@/types/scene'
import { badRequest, fsTry } from './errors'

const JsonObject = Schema.Record(Schema.String, Schema.Unknown)

/**
 * A request's JSON body, which must be an object. Fails with the 400 texts
 * the routes have always sent: "Invalid JSON", "Body must be a JSON object".
 */
export const readJsonObject = (req: Request) =>
  Effect.gen(function* () {
    const body: unknown = yield* Effect.tryPromise({ try: () => req.json(), catch: () => badRequest('Invalid JSON') })
    return yield* Schema.decodeUnknownEffect(JsonObject)(body).pipe(
      Effect.mapError(() => badRequest('Body must be a JSON object')),
    )
  })

/**
 * Checks JSON text against a Schema and returns the parsed value as it is.
 * The decode is the check; keeping the parsed value keeps keys the Schema
 * does not name, so a write-back of the file does not drop them.
 */
export const parseChecked = <S extends Schema.Codec<unknown, unknown>>(schema: S, text: string) =>
  Effect.gen(function* () {
    yield* Schema.decodeUnknownEffect(Schema.fromJsonString(schema))(text)
    const value: S['Type'] = JSON.parse(text)
    return value
  })

/** A project's manifest, or null when it cannot be read or does not match ProjectManifest. */
export const readProjectManifest = (file: string): Effect.Effect<ProjectManifest | null> =>
  fsTry('read', file, () => readFile(file, 'utf-8')).pipe(
    Effect.flatMap((text) => parseChecked(ProjectManifest, text)),
    Effect.orElseSucceed(() => null),
  )
