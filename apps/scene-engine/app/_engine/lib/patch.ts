export function patchFromDottedKey(dottedKey: string, value: unknown): Record<string, unknown> {
  const keys = dottedKey.split('.')
  const last = keys.pop() ?? ''
  const root: Record<string, unknown> = {}
  let cursor: Record<string, unknown> = root
  for (const key of keys) {
    const next: Record<string, unknown> = {}
    cursor[key] = next
    cursor = next
  }
  cursor[last] = value
  return root
}
