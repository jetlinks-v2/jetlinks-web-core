import i18n from '@jetlinks-web-core/locales'
import type { ObjectCatalogEntry } from '../../api/relation-objects'
import type { objectCapabilitiesApi } from '../../object-capability/api'
import type { ObjectFunctionMetadata, ObjectPropertyMetadata, ObjectQueryTarget, ObjectValueType, QuerySpec } from '../../object-capability/types'
import { numericValueTypes, valueFieldName } from '../../object-capability/valueDisplay'
import { i18nText } from '../I18n/text'
import { getTermTypeOption } from '../Search/Filter/setting'
import type { ConditionFieldSchema, ConditionFieldSearchConfig, ConditionTermOption } from './types'

const title = (field: ObjectFunctionMetadata | ObjectPropertyMetadata) =>
  field.i18nName || valueFieldName(field, i18n.global.locale.value)

function editor(type: ObjectValueType): ConditionFieldSearchConfig {
  if (type.type === 'enum') {
    return {
      type: 'select',
      options: type.elements?.map(({ value, text, textI18n }) => ({
        value, label: i18nText(text ?? String(value), textI18n, i18n.global.locale.value),
      })),
    }
  }
  if (type.type === 'boolean') {
    return {
      type: 'select',
      options: [{ value: true, label: type.trueText || 'true' }, { value: false, label: type.falseText || 'false' }],
    }
  }
  if (numericValueTypes.includes(type.type)) {
    if (type.unit === 'milliseconds' && type.min === 0) return { type: 'duration' }
    return { type: 'number', componentProps: { addonAfter: type.unit, min: type.min ?? undefined, max: type.max ?? undefined } }
  }
  return { type: type.type === 'date' ? 'date' : 'string' }
}

/** 声明限定可用操作符。标准操作符沿用组件文案，扩展操作符读取自己的命令输入。 */
export function querySpecFields(spec: QuerySpec): ConditionFieldSchema[] {
  return spec.properties.filter(field => field.operators?.length).map(field => {
    const operands = { ...spec.operands }
    const search = { ...editor(field.valueType), routeAlias: field.id, operands }
    search.termOptions = field.operators.map(value => {
      const fn = field.operatorMetadata?.find(item => item.id === value)
      if (!fn) {
        if (field.valueType.type === 'object' && operands[value] === 'single') {
          return { value, label: getTermTypeOption(value)?.label || value, valueField: field }
        }
        return value
      }
      const option: ConditionTermOption = {
        value, label: title(fn), description: fn.i18nDescription || fn.description,
      }
      const inputs = fn.inputs ?? []
      const input = inputs.length === 1 && inputs[0].id === 'value' ? inputs[0] : undefined
      const nested = input?.expands?.querySpec as QuerySpec | undefined
      operands[value] ??= inputs.length ? 'single' : 'none'
      if (nested) {
        option.nestedFields = querySpecFields(nested)
      } else if (inputs.length) {
        option.valueField = input ?? { id: value, name: option.label, valueType: { type: 'object', properties: inputs } }
      }
      return option
    })
    return { dataIndex: field.id, title: title(field), description: field.i18nDescription || field.description, search }
  })
}

function catalogFields(entry: ObjectCatalogEntry) {
  const spec = entry.metadata.querySpec as QuerySpec | undefined
  if (!spec) return []
  return querySpecFields(spec).map(field => {
    const property = spec.properties.find(item => item.id === field.dataIndex)
    const ref = property?.expands?.catalogFieldReference as { semanticGroup: boolean } | undefined
    const scope = ref?.semanticGroup ? i18n.global.t('components.ConditionFilter.semanticGroup') : entry.objectName || entry.thingId
    if (scope) field.title = `${field.title} · ${scope}`
    return field
  })
}

type FieldClient = Pick<ReturnType<typeof objectCapabilitiesApi>,
  'describeObjects' | 'describeQuery' | 'queryFields' | 'resolveQueryFields'>

/** 未声明返回 undefined，显式空声明返回 []。权限和请求错误交由调用方处理。 */
export async function loadObjectQueryFields(api: FieldClient, target: ObjectQueryTarget, signal?: AbortSignal) {
  let spec: QuerySpec | undefined
  if (target.source) {
    const fn = await api.describeQuery(target.source, signal)
    const input = target.input == null ? fn : fn.inputs?.find(item => item.id === target.input)
    spec = input?.expands?.querySpec as QuerySpec | undefined
  } else {
    spec = await api.describeObjects(target.objectType, signal)
  }
  if (!spec) return undefined
  const fields = querySpecFields(spec)
  if (!spec.fieldSources?.length) return fields

  const pageSize = 20
  const sourceKey = target.source ? [target.source.member, target.input] : target.objectType
  fields.push({
    dataIndex: '$queryFields:' + JSON.stringify(sourceKey),
    title: i18n.global.t('components.ConditionFilter.fieldSelect.title'),
    search: {
      type: 'string',
      async loadSuggestions(keyword, { signal, pageIndex }) {
        const entries = await api.queryFields(target, {
          firstPageIndex: 0, pageIndex, pageSize, filter: { keyword },
        }, signal)
        const unique = new Map(entries.flatMap(catalogFields).map(field => [field.dataIndex, field]))
        return {
          items: Array.from(unique, ([key, field]) => ({ key, title: field.title, description: field.description, field })),
          hasMore: entries.length === pageSize,
        }
      },
      async resolveFields(columns, { signal }) {
        const requested = new Set(columns)
        if (!requested.size) return []
        const rows = await api.resolveQueryFields(target, [...requested], signal)
        return rows.flatMap(({ reference, declaration }) => requested.delete(reference.column)
          ? catalogFields(declaration).filter(field => field.dataIndex === reference.column)
          : [])
      },
    },
  })
  return fields
}
