export type ComponentThumbnail = string | (() => string | Promise<string>)

export function selectComponentThumbnail(...sources: unknown[]): ComponentThumbnail | undefined {
  return sources.find((source): source is ComponentThumbnail =>
    typeof source === 'function' || (typeof source === 'string' && !!source.trim())
  )
}

export async function loadComponentThumbnail(source?: ComponentThumbnail): Promise<string> {
  try {
    const value = typeof source === 'function' ? await source() : source
    return typeof value === 'string' ? value.trim() : ''
  } catch {
    return ''
  }
}
