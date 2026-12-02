import { Effect } from 'effect'
import { NextResponse } from 'next/server'
import { deleteNodeSplit } from '@/features/asset-extraction/store'
import { notFound } from '@/server/errors'
import { runRoute } from '@/server/runtime'

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ projectId: string; screenId: string; nodeId: string }> },
) {
  const { projectId, screenId, nodeId } = await params
  return runRoute(
    deleteNodeSplit({ projectId, screenId, parentNodeId: nodeId }).pipe(
      Effect.map((workspace) => NextResponse.json(workspace)),
      Effect.catchTag('SplitMissing', (missing) => Effect.fail(notFound(missing.message))),
    ),
    { fallback: 'Split deletion failed.' },
  )
}
