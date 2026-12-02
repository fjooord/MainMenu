import { Data } from 'effect'

// The expected failures of the asset-extraction store. Each one carries the
// `message` the routes send as the `error` text of the response.

/** An id, a name or an upload that the store does not accept. */
export class ExtractionInvalid extends Data.TaggedError('ExtractionInvalid')<{
  readonly message: string
}> {}

/** A project, screen or node that does not exist. */
export class ExtractionNotFound extends Data.TaggedError('ExtractionNotFound')<{
  readonly message: string
}> {}

/** The parent node already has a split. The routes send it as a 409. */
export class SplitConflict extends Data.TaggedError('SplitConflict')<{
  readonly message: string
}> {}

/** The parent node has no split to act on. The routes send it as a 404. */
export class SplitMissing extends Data.TaggedError('SplitMissing')<{
  readonly message: string
}> {}

/** The OpenAI image edit call failed or returned no image. */
export class ImageEditError extends Data.TaggedError('ImageEditError')<{
  readonly message: string
  readonly cause?: unknown
}> {}

/** The Anthropic prompt draft call failed or returned no usable prompts. */
export class PromptDraftError extends Data.TaggedError('PromptDraftError')<{
  readonly message: string
  readonly cause?: unknown
}> {}

export const causeMessage = (cause: unknown) => (cause instanceof Error ? cause.message : String(cause))
