import { Effect } from 'effect'
import { NextResponse } from 'next/server'
import { createScreen, type UploadedImageFile } from '@/features/asset-extraction/store'
import { badRequest, RouteFailure } from '@/server/errors'
import { runRoute } from '@/server/runtime'

export async function POST(req: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params
  return runRoute(
    Effect.gen(function* () {
      const form = yield* Effect.tryPromise({
        try: () => req.formData(),
        catch: (cause) =>
          new RouteFailure({ status: 500, error: cause instanceof Error ? cause.message : 'Screen creation failed.' }),
      })
      const name = form.get('name')
      const source: unknown = form.get('source')
      if (typeof name !== 'string') return yield* badRequest('Screen name is required.')
      if (!isUploadedImageFile(source)) return yield* badRequest('Source image is required.')
      const screen = yield* createScreen(projectId, name, source)
      return NextResponse.json(screen)
    }),
    { fallback: 'Screen creation failed.' },
  )
}

function isUploadedImageFile(value: unknown): value is UploadedImageFile {
  return (
    typeof value === 'object' &&
    value !== null &&
    'name' in value &&
    typeof value.name === 'string' &&
    'type' in value &&
    typeof value.type === 'string' &&
    'arrayBuffer' in value &&
    typeof value.arrayBuffer === 'function'
  )
}
