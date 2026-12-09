import type { PropertyReferenceMapping } from '../object-capability/types'
import { parseJsonResponseWithPrecision } from '../utils/json'

export interface ExtensionTarget { target: string; bindingKeys: string[] }
export const extensionSchemaPageSize = 20
export type ExtensionFieldType = 'STRING' | 'TEXT' | 'NUMBER' | 'DATE' | 'DATETIME' | 'BOOLEAN' | 'JSON' | 'ENUM'
export type ExtensionFieldKind = ExtensionFieldType | 'REFERENCE'
export interface ExtensionField {
  id: string; name: string; type: ExtensionFieldType; required: boolean
  minimum?: number | string; maximum?: number | string; maxLength?: number; multiple?: boolean
  optionSource?: { type: 'custom' | 'dictionary'; dictionaryId?: string; items: Array<{ value: string; text: string; enabled?: boolean }> }
  optionBits?: Record<string, number>; selectableOptions?: string[]
  i18nMessages?: Record<string, Record<string, string>>
  expands?: Record<string, unknown> & { reference?: PropertyReferenceMapping; semanticRole?: string; participation?: { contextProperty: string }; ui?: { renderer?: string; options?: Record<string, unknown> } }
}
export const extensionFieldKind = (field: ExtensionField): ExtensionFieldKind => field.expands?.reference ? 'REFERENCE' : field.type
export interface ExtensionSchema {
  id: string; schemaKey: string; assetType: string; bindingKey: string; name: string
  enabled: boolean; version: number; storageProviderId?: string
  fields: Record<string, ExtensionField>
  i18nMessages?: Record<string, Record<string, string>>
}
async function result<T>(operation: Promise<unknown>): Promise<T> {
  const response = await operation as { status: number; result: T; message?: string }
  if (response.status !== 200) throw new Error(response.message || String(response.status))
  return response.result
}
export function createExtensionSchemaApi(request: { post(url: string, data: unknown, options?: Record<string, unknown>): Promise<unknown> }) { return {
  list: (target: ExtensionTarget, pageIndex: number) => result<{ data: ExtensionSchema[]; total: number }>(request.post('/entity-extension/schema/_query', {
    pageIndex, pageSize: extensionSchemaPageSize, sorts: [{ name: 'id', order: 'asc' }], terms: [{ column: 'assetType', value: target.target }, { column: 'bindingKey', termType: 'in', value: target.bindingKeys }]
  }, { hiddenError: true, transformResponse: parseJsonResponseWithPrecision })),
  save: (schema: ExtensionSchema) => result<ExtensionSchema>(request.post('/entity-extension/schema/_definition', schema, { hiddenError: true, transformResponse: parseJsonResponseWithPrecision }))
} }
export type ExtensionSchemaApi = ReturnType<typeof createExtensionSchemaApi>

/** Configuration-time compatibility uses the backend's existing logical type projection. */
export const extensionFieldValueType = (type: ExtensionFieldType): string => ({
  STRING: 'string', TEXT: 'string', NUMBER: 'double', DATE: 'date', DATETIME: 'date', BOOLEAN: 'boolean', JSON: 'object', ENUM: 'enum',
})[type]
