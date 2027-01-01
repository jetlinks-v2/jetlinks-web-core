import i18n from '@jetlinks-web-core/locales'
import type { ObjectFunctionMetadata, ObjectPropertyMetadata, ObjectValueType } from '../../object-capability/types'
import { numericValueTypes } from '../../object-capability/valueDisplay'
import { i18nText } from '../I18n/text'
import type { I18nMessages } from '../I18n/types'
import { getTermTypeOption, isNullaryTermType, isRangeTermType, isSetTermType } from '../Search/Filter/setting'
import type { ConditionFilterField } from './types'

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
  const options = schema.type === 'boolean'
    ? [{ value: true, label: i18nText(schema.trueText || labels.trueText, messages?.trueText, locale) },
      { value: false, label: i18nText(schema.falseText || labels.falseText, messages?.falseText, locale) }]
    : (schema.elements || []).map(item => ({ value: item.value,
      label: i18nText(item.text || String(item.value), item.textI18n || messages?.[`elements.${item.value}.text`], locale) }))
  return {
    type: selectable ? 'select' : numericValueTypes.includes(schema.type) ? 'number' : schema.type === 'date' ? 'date' : 'string',
    ...(selectable ? { options } : {}),
    ...(typeof schema.unit === 'string' && schema.unit ? { componentProps: { addonAfter: schema.unit } } : {}),
  }
}

function operand(operator: string) {
  if (getTermTypeOption(operator)?.value !== operator) return
  return isNullaryTermType(operator) ? 'none' : isSetTermType(operator) ? 'list' : isRangeTermType(operator) ? 'range' : 'single'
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
    if (!shared.every(item => item.valueType.type === valueType.type
      && item.valueType.unit === valueType.unit)) return []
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
      dataIndex: id,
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
