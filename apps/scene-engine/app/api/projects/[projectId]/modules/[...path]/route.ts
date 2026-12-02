import { projectFileResponse } from '@/lib/project-file-serving'

// TODO(port:A-FN): GET: it returns `projectFileResponse(projectId, 'modules', path)`, which may be a Promise
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ projectId: string; path: string[] }> },
) {
  const { projectId, path } = await params
  return projectFileResponse(projectId, 'modules', path)
}
