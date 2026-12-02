/** The text the old forms showed for a failed request. */
import type { ApiError } from '../../../shared/api'

/**
 * The API's own `error` text, or `<prefix>: <status>` when it sent none, as
 * the old forms wrote `json.error ?? \`${prefix}: ${res.status}\``.
 */
export const failureText = (error: ApiError, prefix: string): string =>
  error.status > 0 && error.message === `HTTP ${error.status}` ? `${prefix}: ${error.status}` : error.message

/** The API's own `error` text, or `fallback` when it sent none, as the old forms wrote `payload.error ?? fallback`. */
export const failureOr = (error: ApiError, fallback: string): string =>
  error.status > 0 && error.message === `HTTP ${error.status}` ? fallback : error.message
