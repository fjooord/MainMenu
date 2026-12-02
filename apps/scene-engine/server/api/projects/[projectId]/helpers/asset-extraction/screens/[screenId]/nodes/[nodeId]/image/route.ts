import { readFile } from 'node:fs/promises'
import { Effect } from 'effect'
import { resolveNodeImage } from '@/features/asset-extraction/store'
import { fsTry, notFound } from '@/server/errors'
import { runRoute } from '@/server/runtime'

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ projectId: string; screenId: string; nodeId: string }> },
) {
  const { projectId, screenId, nodeId } = await params
  return runRoute(
    Effect.gen(function* () {
      const resolved = yield* resolveNodeImage(projectId, screenId, nodeId)
      if (!resolved) return yield* notFound('Image not found.')
      const bytes = yield* fsTry('readFile', resolved.filePath, () => readFile(resolved.filePath))
      return new Response(new Uint8Array(bytes), {
        headers: {
          'content-type': resolved.contentType,
          'cache-control': 'public, max-age=31536000, immutable',
        },
      })
    }),
    { fallback: 'Image loading failed.' },
  )
}
