import type { TableSource } from '../../utils/readTableFile'

export interface TablePreviewColumn {
  key: string
  label: string
  aliases?: readonly string[]
  required?: boolean
  multiple?: boolean
}
export interface TablePreviewSelection {
  fileName: string
  table: TableSource
  mapping: Record<string, number[]>
}

const normalize = (label: string) => label.trim().replace(/^\*|\*$/g, '').trim()

/** Match only a unique declared header. A column shared by two targets needs a choice. */
export function matchTableColumns(header: string[], columns: readonly TablePreviewColumn[]) {
  const claims = new Map<number, number>()
  const candidates = columns.map(column => {
    const labels = new Set([column.label, ...(column.aliases || [])].map(normalize).filter(Boolean))
    const matches: number[] = []
    header.forEach((cell, i) => {
      if (labels.has(normalize(cell))) {
        matches.push(i)
        claims.set(i, (claims.get(i) || 0) + 1)
      }
    })
    return matches
  })
  return Object.fromEntries(columns.map(({ key }, i) => {
    const matches = candidates[i]
    return [key, matches.length === 1 && claims.get(matches[0]) === 1 ? matches : []]
  })) as Record<string, number[]>
}

export function validTableColumns(header: string[], columns: readonly TablePreviewColumn[], mapping: Record<string, number[]>) {
  const used = new Set<number>()
  return columns.length > 0 && columns.every(({ key, required, multiple }) => {
    const indexes = mapping[key] ?? []
    if ((required && !indexes.length) || (!multiple && indexes.length > 1)) return false
    for (const index of indexes) {
      if (!Number.isInteger(index) || !header[index]?.trim() || used.has(index)) return false
      used.add(index)
    }
    return true
  }) && used.size > 0
}
