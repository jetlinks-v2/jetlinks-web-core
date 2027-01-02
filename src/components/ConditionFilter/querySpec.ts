import i18n from '@jetlinks-web-core/locales'
import { isSafeNumber } from 'lossless-json'
import type { ObjectFunctionMetadata, ObjectPropertyMetadata, ObjectValueType } from '../../object-capability/types'
import { numericValueTypes } from '../../object-capability/valueDisplay'
import { i18nText } from '../I18n/text'
import type { I18nMessages } from '../I18n/types'
import { getTermTypeOption, isNullaryTermType, isRangeTermType, isSetTermType } from '../Search/Filter/setting'
import type { ConditionFilterField, ConditionTerm } from './types'

interface QueryProperty extends ObjectPropertyMetadata {
  i18nName?: string
  operators: string[]
  operatorMetadata?: Array<ObjectFunctionMetadata & { i18nName?: string }>
}

export interface QuerySpec {
  properties: QueryProperty[]
  operands?: Record<string, 'none' | 'single' | 'list' | 'range'>
}

/** 值编辑与目录来源无关，字段身份和允许的操作由调用方提供。 */
export function conditionValueSearch(schema: ObjectValueType, locale: string,
  labels: { trueText: string; falseText: string }) {
  const messages = schema.expands?.i18nMessages as I18nMessages | undefined
  const selectable = schema.type === 'enum' || schema.type === 'boolean'
  const numeric = numericValueTypes.includes(schema.type)
  const unit = typeof schema.unit === 'string' && schema.unit ? { addonAfter: schema.unit } : undefined
  const options = schema.type === 'boolean'
    ? [{ value: true, label: i18nText(schema.trueText || labels.trueText, messages?.trueText, locale) },
      { value: false, label: i18nText(schema.falseText || labels.falseText, messages?.falseText, locale) }]
    : (schema.elements || []).map(item => ({ value: item.value,
      label: i18nText(item.text || String(item.value), item.textI18n || messages?.[`elements.${item.value}.text`], locale) }))
  return {
    type: selectable ? 'select' : numeric ? 'number' : schema.type === 'date' ? 'date' : 'string',
    ...(selectable ? { options } : {}),
    ...(numeric ? { componentProps: { ...unit, stringMode: true }, parseNumber } : unit ? { componentProps: unit } : {}),
  }
}

const parseNumber = (value: string) => isSafeNumber(value) ? Number(value) : value

function operand(operator: string) {
  if (getTermTypeOption(operator)?.value !== operator) return
  return isNullaryTermType(operator) ? 'none' : isSetTermType(operator) ? 'list' : isRangeTermType(operator) ? 'range' : 'single'
}

/** 同语义的数值可共用十进制编辑器。枚举按实际编码比较，忽略翻译和声明顺序。 */
function sameDomain(a: ObjectValueType, b: ObjectValueType, semantic: boolean) {
  if (a === b) return true
  if (a.unit !== b.unit) return false
  if (a.type !== b.type) return semantic && numericValueTypes.includes(a.type) && numericValueTypes.includes(b.type)
  if (a.type === 'boolean') return a.trueValue === b.trueValue && a.falseValue === b.falseValue
  if (a.type !== 'enum') return true
  const values = new Set(a.elements?.map(item => String(item.value)))
  const other = new Set(b.elements?.map(item => String(item.value)))
  return values.size === other.size && [...values].every(value => other.has(value))
}

/** 仅当调用方能把未声明字段的来源处理为不命中时，才可以使用并集。 */
export function querySpecFields(input: QuerySpec | QuerySpec[], mode: 'intersection' | 'union' = 'intersection'): ConditionFilterField[] {
  const specs = Array.isArray(input) ? input : [input]
  const byId = new Map<string, { field: QueryProperty; spec: QuerySpec }[]>()
  for (const spec of specs) {
    for (const field of new Map(spec.properties.map(item => [item.id, item])).values()) {
      const members = byId.get(field.id) ?? []
      members.push({ field, spec })
      byId.set(field.id, members)
    }
  }
  const locale = String(i18n.global.locale.value)
  return [...byId].flatMap(([id, members]) => {
    if (!id || (mode === 'intersection' && members.length !== specs.length)) return []
    const shared = members.map(member => member.field)
    const field = shared[0]
    const { valueType } = field
    const key = field.expands?.querySemanticKey
    const semantic = typeof key === 'string' && !!key && shared.every(item => item.expands?.querySemanticKey === key)
    if (!shared.every(item => sameDomain(valueType, item.valueType, semantic))) return []
    const editor = conditionValueSearch(valueType, locale, {
      trueText: i18n.global.t('MetadataValueItem.true'), falseText: i18n.global.t('MetadataValueItem.false'),
    })
    if ((editor.type === 'string' && valueType.type !== 'string') || (editor.type === 'select' && !editor.options?.length)) return []

    const common = field.operators.filter(op => shared.every(item => item.operators.includes(op)))
    const latest = shared.map(item => item.operatorMetadata?.find(op => op.id === 'latest'))
    const nested = latest.map(op => op?.inputs?.find(input => input.id === 'value')?.expands?.querySpec as QuerySpec | undefined)
    const nestedFields = common.includes('latest') && nested.every((spec): spec is QuerySpec => Array.isArray(spec?.properties))
      ? querySpecFields(nested) : []
    const operations = common.filter(op => {
      if (op === 'latest') return nestedFields.length > 0
      const shape = operand(op)
      return shape && members.every(({ spec }) => spec.operands?.[op] === shape)
    })
    if (!operations.length) return []
    const messages = field.expands?.i18nMessages as I18nMessages | undefined
    return [{
      dataIndex: id, valueType,
      ...(semantic ? { querySemanticKey: key } : {}),
      title: i18nText(field.i18nName || field.name || id, messages?.name, locale),
      search: {
        ...editor, termTypeOptions: operations,
        ...(nestedFields.length ? {
          nestedTermType: 'latest', nestedFields,
          termOptions: operations.map(op => op === 'latest'
            ? { value: op, label: latest[0]?.i18nName || latest[0]?.name || op } : op),
        } : {}),
      },
    }]
  })
}

/** 在两个已授权的字段集合间迁移已声明的等价条件，无法确定时交给原有失效提示。 */
export function rebindQueryTerms(terms: ConditionTerm[], before: ConditionFilterField[], after: ConditionFilterField[]): ConditionTerm[] {
  return terms.map(term => {
    if (!term.column && term.terms?.length) return { ...term, terms: rebindQueryTerms(term.terms, before, after) }
    if (!term.column || term.terms?.length || !term.termType || term.termType === 'latest') return term
    const old = before.find(item => item.dataIndex === term.column)
    if (!old?.querySemanticKey || !old.search?.termTypeOptions?.includes(term.termType)) return term
    const same = (field: ConditionFilterField) => field.querySemanticKey === old.querySemanticKey
    const targets = after.filter(same)
    const next = targets[0]
    if (targets.length !== 1 || before.filter(same).length !== 1 || !next.search?.termTypeOptions?.includes(term.termType)
      || old.search.type !== next.search.type || !sameDomain(old.valueType, next.valueType, true)) return term
    return { ...term, column: next.dataIndex }
  })
}
