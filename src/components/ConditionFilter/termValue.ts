import {
  conditionOperand, getConditionValueField, getNestedConditionFields,
  isConditionFieldArrayTermType, isConditionFieldNullaryTermType, isConditionFieldRangeTermType,
} from './schema'
import { fieldRequirement } from '../../object-capability/metadata'
import type { ConditionFilterField, ConditionFilterTerm, ConditionTermOption } from './types'

// 旧手工字段使用占位值，v3 也仅对这些历史操作符省略第三项值。
export const legacyNullaryOperators = new Set(['isnull', 'notnull', 'exists', 'missing'])

export const isConditionGroup = (item?: ConditionFilterTerm): item is ConditionFilterTerm & { terms: ConditionFilterTerm[] } =>
  Array.isArray(item?.terms) && (!item.column || item.terms.length > 0)

export const isNilValue = (value: unknown) => {
  return value === undefined || value === null || value === ''
}

export const isCompleteArrayValue = (value: unknown, range: boolean, allowEmptyString = false) =>
  Array.isArray(value) && (range ? value.length === 2 : value.length > 0) &&
  value.every(item => (allowEmptyString && item === '') ||
    (!isNilValue(item) && (typeof item !== 'number' || Number.isFinite(item))))

/** 编辑和回填共用操作符的参数声明。 */
export function isCompleteInputValue(value: unknown, input?: ConditionTermOption['valueField']) {
  if (isNilValue(value)) return false
  const schema = input?.valueType
  if (schema?.type === 'array') return Array.isArray(value)
  if (Array.isArray(value)) return false
  if (schema?.type !== 'object') return typeof value !== 'object'
  if (!value || typeof value !== 'object') return false
  const fields = schema.properties
  if (!fields?.length) return true
  const filled = (field: typeof fields[number]) => !isNilValue((value as Record<string, unknown>)[field.id])
  return fields.some(filled) && fields.every(field => !fieldRequirement(field).required || filled(field))
}

/** 核对声明与参数形态。尚未填完的草稿由有效条件投影排除。 */
export function matchesConditionSchema(
  term: ConditionFilterTerm,
  fields: Record<string, ConditionFilterField>,
  matchesEmpty?: (term: ConditionFilterTerm, nullary: boolean) => boolean
): boolean {
  if (isConditionGroup(term) && !term.terms.every(child => matchesConditionSchema(child, fields, matchesEmpty))) return false
  const { column, termType, value } = term
  if (!column) return isConditionGroup(term)
  const search = fields[column]?.search
  if (!search || !termType) return false
  const shape = conditionOperand(search, termType)
  if (shape === 'list' && Array.isArray(value) && value.includes(null)) return false
  const declared = search.operands && search.termTypeOptions
  if (declared && !declared.includes(termType)) return false
  if (value === undefined) return matchesEmpty?.(term, shape === 'none') ?? true
  const nested = getNestedConditionFields(search, termType)
  if (nested?.length && (declared || Array.isArray(value))) {
    const children = Object.fromEntries(nested.map(field => [field.dataIndex, field]))
    return Array.isArray(value) && value.every(child =>
      child && matchesConditionSchema(child, children, matchesEmpty))
  }
  if (!declared) return true
  if (shape === 'none') return value == null || (value === 1 && legacyNullaryOperators.has(termType))
  if (shape === 'range') return Array.isArray(value) && value.length === 2
  if (shape === 'list') return Array.isArray(value)
  return isCompleteInputValue(value, getConditionValueField(search, termType))
}

export const hasTermValue = (
  item?: ConditionFilterTerm,
  resolve?: (term: ConditionFilterTerm) => ConditionFilterField | undefined
): boolean => {
  if (isConditionGroup(item)) {
    return item.terms.some((child) => hasTermValue(child, resolve))
  }

  if (!item?.termType) {
    return false
  }

  const search = resolve?.(item)?.search
  if (isConditionFieldNullaryTermType(search, item.termType)) {
    return true
  }

  if (Array.isArray(item.value)) {
    if (isConditionFieldArrayTermType(search, item.termType)) {
      const range = isConditionFieldRangeTermType(search, item.termType)
      // 已保存的文本集合可明确包含空串。编辑器仍需区分尚未填写的输入框。
      return isCompleteArrayValue(item.value, range, !range && (!search || search.type === 'string'))
    }

    return item.value.some((val) => !isNilValue(val))
  }

  return !isNilValue(item.value)
}
