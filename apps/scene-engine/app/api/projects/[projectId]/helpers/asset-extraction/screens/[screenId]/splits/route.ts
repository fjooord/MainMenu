import { Effect, Schema } from 'effect'
import { NextResponse } from 'next/server'
import { createSplit } from '@/features/asset-extraction/store'
import { badRequest, RouteFailure } from '@/server/errors'
import { runRoute } from '@/server/runtime'

const SplitTarget = Schema.fromJsonString(Schema.Struct({ parentNodeId: Schema.String, instruction: Schema.String }))
const SplitPrompts = Schema.fromJsonString(Schema.Struct({ targetPrompt: Schema.String, residualPrompt: Schema.String }))

export async function POST(req: Request, { params }: { params: Promise<{ projectId: string; screenId: string }> }) {
  const { projectId, screenId } = await params
  return runRoute(
    Effect.gen(function* () {
      const text = yield* Effect.tryPromise({
        try: () => req.text(),
        catch: (cause) =>
          new RouteFailure({ status: 500, error: cause instanceof Error ? cause.message : 'Split creation failed.' }),
      })
      const target = yield* Schema.decodeUnknownEffect(SplitTarget)(text).pipe(
        Effect.mapError(() => badRequest('Parent node and instruction are required.')),
      )
      const prompts = yield* Schema.decodeUnknownEffect(SplitPrompts)(text).pipe(
        Effect.mapError(() =>
          badRequest('Target and residual prompts are required. Draft prompts before confirming the split.'),
        ),
      )
      const workspace = yield* createSplit({ projectId, screenId, ...target, ...prompts }).pipe(
        Effect.catchTag('SplitConflict', (conflict) =>
          Effect.fail(new RouteFailure({ status: 409, error: conflict.message })),
        ),
      )
      return NextResponse.json(workspace)
    }),
    { fallback: 'Split creation failed.' },
  )
}
