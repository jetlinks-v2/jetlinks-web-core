import i18n from '@jetlinks-web-core/locales'
import { isSafeNumber } from 'lossless-json'
import { fieldRequirement } from '../../object-capability/metadata'
import type { ObjectCatalogEntry } from '../../api/relation-objects'
import type { objectCapabilitiesApi } from '../../object-capability/api'
import type { ObjectFunctionMetadata, ObjectPropertyMetadata, ObjectQueryTarget, ObjectValueType, QuerySpec } from '../../object-capability/types'
import { numericValueTypes, valueFieldName } from '../../object-capability/valueDisplay'
import { i18nText } from '../I18n/text'
import type { I18nMessages } from '../I18n/types'
import { getTermTypeOption } from '../Search/Filter/setting'
import { conditionOperand, getConditionValueField, isNestedConditionTerm } from './schema'
import type { ConditionFieldSchema, ConditionTerm, ConditionTermOption } from './types'

export type { QuerySpec } from '../../object-capability/types'

type Member = { field: QuerySpec['properties'][number]; spec: QuerySpec }

// 旧版 QuerySpec 对外约定的字段级子查询。其余操作符的输入只由自身元数据决定。
const legacyNestedTermType = 'latest'

const title = (field: ObjectFunctionMetadata | ObjectPropertyMetadata) =>
  field.i18nName || valueFieldName(field, i18n.global.locale.value)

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
  const componentProps = numeric ? {
    ...unit, stringMode: true,
    ...(schema.min != null && { min: schema.min }),
    ...(schema.max != null && { max: schema.max }),
  } : unit
  return {
    type: selectable ? 'select' : numeric ? 'number' : schema.type === 'date' ? 'date' : 'string',
    ...(selectable ? { options } : {}),
    ...(componentProps && { componentProps }),
    ...(numeric && { parseNumber }),
  }
}

const parseNumber = (value: string) => isSafeNumber(value) ? Number(value) : value

/** 同语义的数值可共用十进制编辑器。枚举按实际编码比较，忽略翻译和声明顺序。 */
function sameDomain(a: ObjectValueType, b: ObjectValueType, semantic: boolean): boolean {
  if (a === b) return true
  if (a.unit !== b.unit) return false
  if (a.type !== b.type) return semantic && numericValueTypes.includes(a.type) && numericValueTypes.includes(b.type)
  if (a.type === 'boolean') return a.trueValue === b.trueValue && a.falseValue === b.falseValue
  if (a.type === 'object') return sameInputs(a.properties ?? [], b.properties ?? [])
  if (a.type === 'array') return a.elementType && b.elementType
    ? sameDomain(a.elementType, b.elementType, false) : a.elementType === b.elementType
  if (a.type !== 'enum') return true
  const values = new Set(a.elements?.map(item => String(item.value)))
  const other = new Set(b.elements?.map(item => String(item.value)))
  return values.size === other.size && [...values].every(value => other.has(value))
}

function sameInputs(a: ObjectPropertyMetadata[], b: ObjectPropertyMetadata[]): boolean {
  return a.length === b.length && a.every(input => {
    const other = b.find(item => item.id === input.id)
    return other && fieldRequirement(input).required === fieldRequirement(other).required &&
      sameDomain(input.valueType, other.valueType, false)
  })
}

/** 用同一份操作符声明生成旧版可用操作列表和新版编辑选项。 */
function sharedOption(value: string, members: Member[]) {
  const functions = members.map(({ field }) => field.operatorMetadata?.find(item => item.id === value))
  const fn = functions[0]
  const standard = getTermTypeOption(value)
  const shapeOf = ({ spec }: Member, i: number) => spec.operands?.[value] ??
    (functions[i] ? (functions[i]?.inputs?.length ? 'single' : 'none') : conditionOperand(undefined, value))
  const shape = shapeOf(members[0], 0)
  if (!members.every((member, i) => shapeOf(member, i) === shape && !!functions[i] === !!fn)) return

  if (!fn) {
    // 未知单值操作符缺少输入声明时，无法判定能否沿用字段的值编辑器。
    if (value === legacyNestedTermType || (!standard && shape === 'single')) return
    if (standard && shape !== conditionOperand(undefined, value)) return
    const field = members[0].field
    if (field.valueType.type === 'object' && shape === 'single') {
      return { shape, option: { value, label: standard?.label || value, valueField: field } }
    }
    return { shape, option: value }
  }

  const option: ConditionTermOption = {
    value, label: title(fn), description: fn.i18nDescription || fn.description,
  }
  const inputs = functions.map(item => item?.inputs ?? [])
  const nested = inputs.map(args => args.length === 1 && args[0].id === 'value'
    ? args[0].expands?.querySpec as QuerySpec | undefined : undefined)
  if (value === legacyNestedTermType || nested.some(Boolean)) {
    if (!nested.every((spec): spec is QuerySpec => Array.isArray(spec?.properties))) return
    option.nestedFields = querySpecFields(nested)
    if (!option.nestedFields.length) return
  } else {
    const args = inputs[0]
    if (!inputs.slice(1).every(other => sameInputs(args, other))) return
    if (args.length) option.valueField = args.length === 1 && args[0].id === 'value'
      ? args[0] : { id: value, name: option.label, valueType: { type: 'object', properties: args } }
  }
  return { shape, option }
}

/** 仅当调用方能把未声明字段的来源处理为不命中时，才可以使用并集。 */
export function querySpecFields(input: QuerySpec | QuerySpec[], mode: 'intersection' | 'union' = 'intersection'): ConditionFieldSchema[] {
  const specs = Array.isArray(input) ? input : [input]
  const byId = new Map<string, Member[]>()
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
    if (editor.type === 'select' && !editor.options?.length) return []
    if (editor.type === 'number' && valueType.unit === 'milliseconds' && valueType.min === 0) editor.type = 'duration'

    const operands: NonNullable<QuerySpec['operands']> = {}
    const termOptions: (string | ConditionTermOption)[] = []
    for (const value of field.operators ?? []) {
      if (!shared.every(item => item.operators?.includes(value))) continue
      const match = sharedOption(value, members)
      if (!match) continue
      operands[value] = match.shape
      termOptions.push(match.option)
    }
    if (!termOptions.length) return []
    const nested = termOptions.find((option): option is ConditionTermOption =>
      typeof option !== 'string' && option.value === legacyNestedTermType)
    return [{
      dataIndex: id, valueType, title: title(field), description: field.i18nDescription || field.description,
      ...(semantic ? { querySemanticKey: key } : {}),
      search: {
        ...editor, routeAlias: id, operands, termOptions, termTypeOptions: Object.keys(operands),
        ...(nested && { nestedTermType: nested.value, nestedFields: nested.nestedFields }),
      },
    }]
  })
}

/** 在两个已授权的字段集合间迁移已声明的等价条件，无法确定时交给原有失效提示。 */
export function rebindQueryTerms(terms: ConditionTerm[], before: ConditionFieldSchema[], after: ConditionFieldSchema[]): ConditionTerm[] {
  return terms.map(term => {
    if (!term.column && term.terms?.length) return { ...term, terms: rebindQueryTerms(term.terms, before, after) }
    if (!term.column || term.terms?.length || !term.termType) return term
    const old = before.find(item => item.dataIndex === term.column)
    if (!old?.querySemanticKey || !old.search?.termTypeOptions?.includes(term.termType)) return term
    const same = (field: ConditionFieldSchema) => field.querySemanticKey === old.querySemanticKey
    const targets = after.filter(same)
    const next = targets[0]
    if (targets.length !== 1 || before.filter(same).length !== 1 || !next.search?.termTypeOptions?.includes(term.termType)
      || old.search.type !== next.search.type || !sameDomain(old.valueType, next.valueType, true)) return term
    if ([old, next].some(field => isNestedConditionTerm(field.search, term.termType) || getConditionValueField(field.search, term.termType))
      || conditionOperand(old.search, term.termType) !== conditionOperand(next.search, term.termType)) return term
    return { ...term, column: next.dataIndex }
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
