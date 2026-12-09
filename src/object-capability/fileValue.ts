import type { ObjectValueType } from './types'

/** Public projection of the platform FileInfo; access URLs and credentials are resolved at viewing time. */
export interface FileValue {
  id: string
  name: string
  extension?: string
  length?: number
  sha256?: string
  createTime?: number
}

export function isFileValueType(type?: ObjectValueType): boolean {
  return type?.type === 'object' && !!type.expands?.semanticTypes?.includes('file')
}

export function fileValueType(): ObjectValueType {
  return {
    type: 'object',
    expands: { semanticTypes: ['file'] },
    properties: ['id', 'name', 'extension', 'length', 'sha256', 'createTime'].map((id) => ({
      id,
      valueType: { type: id === 'length' || id === 'createTime' ? 'long' : 'string' }
    }))
  }
}

export function fileValue(value: unknown): FileValue | undefined {
  if (!value || typeof value !== 'object' || !('id' in value) || typeof value.id !== 'string' || !value.id) return
  const info = value as Partial<FileValue>
  return {
    id: info.id!,
    name: typeof info.name === 'string' ? info.name : info.id!,
    ...(typeof info.extension === 'string' ? { extension: info.extension } : {}),
    ...(typeof info.length === 'number' ? { length: info.length } : {}),
    ...(typeof info.sha256 === 'string' ? { sha256: info.sha256 } : {}),
    ...(typeof info.createTime === 'number' ? { createTime: info.createTime } : {})
  }
}
