import { Effect, Schema } from 'effect'
import { NextResponse } from 'next/server'
import { draftSplitPrompts } from '@/features/asset-extraction/store'
import { badRequest, RouteFailure } from '@/server/errors'
import { runRoute } from '@/server/runtime'

const DraftBody = Schema.fromJsonString(Schema.Struct({ instruction: Schema.String }))

export async function POST(
  req: Request,
  { params }: { params: Promise<{ projectId: string; screenId: string; nodeId: string }> },
) {
  const { projectId, screenId, nodeId } = await params
  return runRoute(
    Effect.gen(function* () {
      const text = yield* Effect.tryPromise({
        try: () => req.text(),
        catch: (cause) =>
          new RouteFailure({ status: 500, error: cause instanceof Error ? cause.message : 'Prompt draft failed.' }),
      })
      const body = yield* Schema.decodeUnknownEffect(DraftBody)(text).pipe(
        Effect.mapError(() => badRequest('Split instruction is required.')),
      )
      const draft = yield* draftSplitPrompts({ projectId, screenId, parentNodeId: nodeId, instruction: body.instruction }).pipe(
        Effect.catchTag('SplitConflict', (conflict) =>
          Effect.fail(new RouteFailure({ status: 409, error: conflict.message })),
        ),
      )
      return NextResponse.json(draft)
    }),
    { fallback: 'Prompt draft failed.' },
  )
}
