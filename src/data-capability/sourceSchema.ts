import { isNumber, isSafeNumber } from 'lossless-json'

export interface SourceSemantics { semanticId?:string; semanticTypes?:string[]; semanticRole?:string; valueKind?:string }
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
    && (!required.valueKind || required.valueKind === metadata.valueKind)
    && (!required.semanticRole || required.semanticRole === metadata.semanticRole)
    && (required.semanticTypes || []).every(type=>types.includes(type))
}

export type SourceScalarType = 'number' | 'boolean' | 'string'
const integerTypes = new Set<unknown>(['byte', 'short', 'int', 'long', 'integer', 'bigint'])
const numericTypes = new Set([...integerTypes, 'float', 'double', 'number', 'decimal'])

/** 编码和字面量在进入表达式前必须可安全表示。整数类型还须拒绝小数。 */
export function isSourceNumber(value: number, type?: unknown): boolean {
  if (!Number.isFinite(value)) return false
  if (Number.isInteger(value) ? !Number.isSafeInteger(value) : integerTypes.has(type)) return false
  switch (type) {
    case 'byte': return value >= -128 && value <= 127
    case 'short': return value >= -32768 && value <= 32767
    case 'integer':
    case 'int': return value >= -2147483648 && value <= 2147483647
    case 'float': {
      // 对齐执行端 Float.toString 的十进制往返约束，避免静默截成另一个值。
      const single = Math.fround(value)
      if (!Number.isFinite(single)) return false
      for (let digits = 2; digits <= 9; digits++) {
        const decimal = Number(single.toPrecision(digits))
        if (Math.fround(decimal) === single) return decimal === value
      }
      return false
    }
    default: return true
  }
}

function primitive(type: unknown): SourceScalarType | undefined {
  if (typeof type !== 'string') return
  if (numericTypes.has(type)) return 'number'
  if (type === 'boolean') return 'boolean'
  if (type === 'string' || type === 'text') return 'string'
}

/** 仅按显式编码类型还原序列化的枚举值，保留字符串编码中的前导零。 */
export function sourceEnumCode(schema: Record<string, unknown>, value: unknown): unknown {
  const declared = (schema.valueType as { type?: unknown } | undefined)?.type
  const type = primitive(declared)
  if (type === 'number' && typeof value === 'string') {
    if (!isNumber(value) || !isSafeNumber(value)) return
    value = Number(value)
  }
  if (type === 'boolean' && (value === 'true' || value === 'false')) return value === 'true'
  if (declared != null && type !== typeof value) return
  if (typeof value === 'number' && !isSourceNumber(value, declared)) return
  return value
}

export function sourceIsList(schema: Record<string, unknown>) {
  return schema.type === 'array' || (schema.type === 'enum' && schema.multi === true)
}

/** 未声明编码类型的枚举仅在所有选项具有同一标量类型时可用于比较。 */
export function sourceScalarType(schema?: Record<string, unknown>): SourceScalarType | undefined {
  if (schema?.type !== 'enum') return primitive(schema?.type)
  if (sourceIsList(schema) || !Array.isArray(schema.elements) || !schema.elements.length) return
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
  if (actual.type === 'enum') {
    if (!Array.isArray(actual.elements)) return false
    const type = sourceScalarType(actual)
    if (!type) return false
    if (required.type === 'enum') {
      if (!Array.isArray(required.elements) || !required.elements.length) return true
      if (sourceScalarType(required) !== type) return false
      const allowed = new Set(required.elements.map(item => sourceEnumCode(required, item.value)))
      return actual.elements.every(item => allowed.has(sourceEnumCode(actual, item.value)))
    }
    if (integerTypes.has(required.type)) {
      return actual.elements.every(item => Number.isSafeInteger(sourceEnumCode(actual, item.value)))
    }
    return primitive(required.type) === type
  }
  const type = primitive(required.type)
  return required.type === actual.type || (type !== undefined && type === sourceScalarType(actual))
}
