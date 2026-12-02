import { Effect, Schema } from 'effect'
import { NextResponse } from 'next/server'
import { setNodeFinal } from '@/features/asset-extraction/store'
import { RouteFailure } from '@/server/errors'
import { runRoute } from '@/server/runtime'

// `final` is any JSON value; only `false` clears the final state.
const FinalBody = Schema.fromJsonString(Schema.Struct({ final: Schema.optionalKey(Schema.Unknown) }))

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
          new RouteFailure({ status: 500, error: cause instanceof Error ? cause.message : 'Node update failed.' }),
      })
      const body = yield* Schema.decodeUnknownEffect(FinalBody)(text)
      const node = yield* setNodeFinal({ projectId, screenId, nodeId, final: body.final !== false })
      return NextResponse.json(node)
    }),
    { fallback: 'Node update failed.' },
  )
}
