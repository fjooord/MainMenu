import { Effect } from 'effect'
import { NextResponse } from 'next/server'
import { generateNodeSplitImages } from '@/features/asset-extraction/store'
import { notFound } from '@/server/errors'
import { runRoute } from '@/server/runtime'

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ projectId: string; screenId: string; nodeId: string }> },
) {
  const { projectId, screenId, nodeId } = await params
  return runRoute(
    generateNodeSplitImages({ projectId, screenId, parentNodeId: nodeId }).pipe(
      Effect.map((workspace) => NextResponse.json(workspace)),
      Effect.catchTag('SplitMissing', (missing) => Effect.fail(notFound(missing.message))),
    ),
    { fallback: 'Split image generation failed.' },
  )
}
