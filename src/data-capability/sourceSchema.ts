export interface SourceSemantics { semanticId?:string; semanticTypes?:string[]; semanticRole?:string }
export interface SourceReference {
  provider: string
  sourceType: string
  configuration: Record<string, unknown>
  subject?: {type:string;id:string}
}

/** 只匹配来源显式声明，不推测名称或同义词。 */
export function sourceMatchesSemantics(required:SourceSemantics | undefined, metadata:Record<string,unknown> = {}):boolean {
  if (!required) return true
  const types = Array.isArray(metadata.semanticTypes) ? metadata.semanticTypes : []
  return (!required.semanticId || required.semanticId === metadata.semanticId)
    && (!required.semanticRole || required.semanticRole === metadata.semanticRole)
    && (required.semanticTypes || []).every(type=>types.includes(type))
}

export type SourceScalarType = 'number' | 'boolean' | 'string'
const numericTypes = new Set(['byte', 'short', 'int', 'long', 'bigint', 'float', 'double', 'number', 'integer', 'decimal'])

function primitive(type: unknown): SourceScalarType | undefined {
  if (typeof type !== 'string') return
  if (numericTypes.has(type)) return 'number'
  if (type === 'boolean') return 'boolean'
  if (type === 'string' || type === 'text') return 'string'
}

/** 仅按显式编码类型还原序列化的枚举值，保留字符串编码中的前导零。 */
export function sourceEnumCode(schema: Record<string, unknown>, value: unknown): unknown {
  const type = primitive((schema.valueType as { type?: unknown } | undefined)?.type)
  if (type === 'number' && typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) return Number(value)
  if (type === 'boolean' && (value === 'true' || value === 'false')) return value === 'true'
  return value
}

/** 未声明编码类型的枚举仅在所有选项具有同一标量类型时可用于比较。 */
export function sourceScalarType(schema?: Record<string, unknown>): SourceScalarType | undefined {
  if (schema?.type !== 'enum') return primitive(schema?.type)
  if (!Array.isArray(schema.elements) || !schema.elements.length) return
  const declared = (schema.valueType as { type?: unknown } | undefined)?.type
  const type = declared == null ? primitive(typeof schema.elements[0]?.value) : primitive(declared)
  if (type && schema.elements.every(item => typeof sourceEnumCode(schema, item?.value) === type)) return type
}

/** 数值类型可参与同一算式，未知类型不按名称推断兼容性。 */
export function sourceMatchesType(required:Record<string,unknown> | undefined, actual:Record<string,unknown> | undefined):boolean {
  if (!required?.type) return true
  if (!actual?.type) return false
  if (required.type === 'object' && actual.type === 'object') {
    const fields = new Map((Array.isArray(actual.properties) ? actual.properties : []).map(field=>[field.id,field.valueType]))
    return (Array.isArray(required.properties) ? required.properties : []).every(field=>fields.has(field.id) && sourceMatchesType(field.valueType,fields.get(field.id)))
  }
  if (required.type === 'array' && actual.type === 'array') return sourceMatchesType(required.elementType as Record<string,unknown> | undefined,actual.elementType as Record<string,unknown> | undefined)
  if (required.type === 'enum' && actual.type === 'enum' && Array.isArray(required.elements) && required.elements.length) {
    return Array.isArray(actual.elements) && actual.elements.length > 0 && actual.elements.every(item=>(required.elements as {value:unknown}[]).some(option=>sourceEnumCode(required,option.value) === sourceEnumCode(actual,item.value)))
  }
  const type = primitive(required.type)
  return required.type === actual.type || (type !== undefined && type === sourceScalarType(actual))
}
