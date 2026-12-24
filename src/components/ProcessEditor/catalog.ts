import { isNumber, isSafeNumber } from 'lossless-json'
import { isEqual } from 'lodash-es'
import { sourceEnumCode, sourceIsList, sourceMatchesType, sourceScalarType } from '@jetlinks-web-core/data-capability/sourceSchema'
import { instanceFunctionKind } from '../../object-capability/metadata'
import type { ObjectReference, ObjectFunctionMetadata, ObjectPropertyMetadata, ObjectProviderModel } from '../../object-capability/types'
import { fitsObjectExpression, validExpressionKey } from '../Expression/validation'
import { argumentId, MAX_NODES, LEGACY_AUTOMATION, operators, readingOrigin, scalar, validFieldKey, type Argument, type Operation, type Reading } from './sequence'

export interface Option {
  provider: string
  providerName?: string
  capability: string
  name: string
  reliable: boolean
  invalidLookup?: boolean
  completion?: 'accepted'
  fields: { key: string; name?: string; choices: (ObjectPropertyMetadata & { current?: ObjectReference })[]; nested: boolean; required: boolean }[]
  omitsArrays?: boolean
}

// 选择、回显和参数校验使用同一组类型化的编码，不改写原始模型。
export function inputField(field: ObjectPropertyMetadata): ObjectPropertyMetadata {
  const spec = field.valueType
  if (spec.type === 'boolean') return { ...field, valueType: { ...spec, trueValue: true, falseValue: false } }
  if (spec.type !== 'enum' || !spec.elements) return field
  const elements = spec.elements.map(item => ({ ...item, value: sourceEnumCode(spec, item.value) }))
  return { ...field, valueType: { ...spec, elements } }
}

export function scalarInput(type: unknown, value: unknown) {
  return sourceScalarType({ type }) === 'number' && typeof value === 'string' && isNumber(value) && isSafeNumber(value)
    ? Number(value) : value
}

export function scalarLabel(spec: ObjectPropertyMetadata['valueType'], value: unknown) {
  if (spec.type === 'enum') return spec.elements?.find(item => item.value === value)?.text
  if (typeof value === 'boolean') return value ? spec.trueText : spec.falseText
}

function protocolFor(member: ObjectFunctionMetadata, members: ObjectFunctionMetadata[]) {
  const protocol = member.expands?.operationProtocol ?? {}
  if (!protocol || typeof protocol !== 'object' || Array.isArray(protocol)) return
  const { operationIdParameter, lookup, durableIdempotency, completion, resultMode } = protocol as Record<string, unknown>
  if (member.expands?.unbounded === true
    || (completion !== undefined && completion !== 'accepted' && completion !== 'completed')
    || (resultMode !== undefined && resultMode !== 'value' && resultMode !== 'operation')
    || (durableIdempotency !== undefined && typeof durableIdempotency !== 'boolean')
    || (lookup !== undefined && !validFieldKey(lookup))
    || (operationIdParameter !== undefined && (!validFieldKey(operationIdParameter)
      || !member.inputs?.some(input => input.id === operationIdParameter)))) return
  if ((durableIdempotency || lookup) && !operationIdParameter) return
  const query = lookup && members.find(candidate => candidate.id === lookup && instanceFunctionKind(candidate) === 'query'
    && candidate.expands?.unbounded !== true && candidate.expands?.objectTypeQuery == null
    && String(candidate.expands?.batchOnly).toLowerCase() !== 'true'
    && String(candidate.expands?.dataPreparation).toLowerCase() !== 'true'
    && candidate.inputs?.some(input => input.id === operationIdParameter))
  return {
    identity: operationIdParameter,
    invalidLookup: !!lookup && !query,
    reliable: !!operationIdParameter && (lookup ? !!query : durableIdempotency === true),
    ...(completion === 'accepted' ? { completion: 'accepted' as const } : {}),
  }
}

export const requiredInput = (field: ObjectPropertyMetadata) =>
  field.expands?.required === true || field.valueType?.expands?.required === true

// 枚举的数值编码只用于存储和比较相等性。
export function comparisonOperators(field: ObjectPropertyMetadata) {
  return operators(field.valueType.type === 'enum' ? 'string' : sourceScalarType(field.valueType) || 'string')
}

export function valueHint(field: ObjectPropertyMetadata | undefined, value: unknown) {
  if (typeof value !== 'number' || !field) return
  const { min, max, scale } = field.valueType
  if (min != null && max != null && (value < Number(min) || value > Number(max))) return { key: 'range', args: { min, max } }
  if (min != null && value < Number(min)) return { key: 'minimum', args: { min } }
  if (max != null && value > Number(max)) return { key: 'maximum', args: { max } }
  if (typeof scale === 'number' && !matchesScale(value, scale)) return { key: 'precision', args: { scale } }
}

// 输入与同名对象属性可以有不同业务含义，只采用输入自身的声明。
function parameterField(field: ObjectPropertyMetadata) {
  const input = inputField(field)
  return input.name && input.name !== input.id ? input : { ...input, name: input.description || input.id }
}

function option(model: ObjectProviderModel, member: ObjectFunctionMetadata, members: ObjectFunctionMetadata[], legacy: boolean): Option[] {
  const { providerId: provider, name: providerName } = model
  const declared = member.expands
  if (!provider || !member.id || !member.name || !declared || instanceFunctionKind(member) !== 'action') return []
  if (declared.automatable !== true && !(legacy && !('automatable' in declared)
    && Array.isArray(declared.semanticTypes) && declared.semanticTypes.includes(LEGACY_AUTOMATION))) return []
  const fields: Option['fields'] = []
  let omitsArrays = false
  const seen = new Set<string>()
  const protocol = protocolFor(member, members)
  if (!protocol) return []
  for (const field of member.inputs || []) {
    if (!validFieldKey(field.id) || seen.has(field.id)) return []
    seen.add(field.id)
    // 操作标识由过程生成，仍需校验声明，避免重复输入绕过检查。
    if (field.id === protocol.identity) continue
    if (!field.valueType?.type) return []
    // 过程表达式只支持标量和对象。可选列表不生成参数，已保存的非空数组不能被覆盖。
    if (sourceIsList(field.valueType) && !requiredInput(field)) {
      omitsArrays = true
      continue
    }
    const nested = field.valueType.type === 'object'
    const candidates = nested ? field.valueType.properties || [] : [field]
    if (new Set(candidates.map(child => child.id)).size !== candidates.length) return []
    const choices = candidates.filter(child => {
      const ref = child.expands?.reference
      if (!validFieldKey(child.id) || (nested && (!child.name || !validExpressionKey(child.id))) || !sourceScalarType(child.valueType)) return false
      if (!ref) return true
      if (child.valueType.type !== 'string' || !validFieldKey(ref.targetType)) return false
      return ref.matchCurrent == null || ref.matchCurrent === false
        || (ref.matchCurrent === true && validFieldKey(ref.relationId))
    }).map(child => nested ? inputField(child) : parameterField(child))
    if (!choices.length || candidates.filter(requiredInput).length !== choices.filter(requiredInput).length) {
      if (nested && !requiredInput(field)) continue
      return []
    }
    fields.push({ key: field.id, name: field.name, choices, nested, required: requiredInput(field) })
  }
  return [{ provider, providerName, capability: member.id, name: member.name, fields,
    ...(omitsArrays && { omitsArrays }),
    reliable: protocol.reliable, invalidLookup: protocol.invalidLookup, completion: protocol.completion }]
}

export const operationOptions = (models: ObjectProviderModel[], legacy = false) => models.flatMap(model =>
  model.status === 'unavailable' ? [] : (model.metadata.functions || [])
    .flatMap((member, _, members) => option(model, member, members, legacy)))

/** 保留步骤参数的展示顺序。来源调整元数据顺序时，仍按命令的参数名匹配。 */
export function operationInputs(option: Option, operation: Operation) {
  if (option.completion !== operation.completion) return
  const optional: Option['fields'] = []
  let tooLarge = false
  const groups = new Map(option.fields.map(field => [field.key, { field, selected: new Map<string, string | undefined>() }]))
  for (const [index, { path, reading }] of operation.args.entries()) {
    const group = groups.get(path[0])
    const id = path.at(-1)!
    if (!group || path.length !== (group.field.nested ? 2 : 1) || group.selected.has(id)) return
    // 预留重排后最长的步骤标识。
    group.selected.set(id, reading ? argumentId('step' + MAX_NODES, index) : undefined)
  }
  for (const { field, selected } of groups.values()) {
    if (!selected.size) {
      if (field.required) return
      optional.push(field)
    } else if (field.nested) {
      const choices = field.choices.filter(item => !selected.has(item.id))
      if (choices.some(requiredInput)) return
      if (!fitsObjectExpression(selected)) tooLarge = true
      if (choices.length) optional.push({ ...field, choices })
    }
  }
  const fields = operation.args.map(({ path }) => {
    const { field, selected } = groups.get(path[0])!
    const input = field.choices.find(item => item.id === path.at(-1))
    const current = input?.current
    if (!field.nested) return { ...field, input, current, removeGroup: false }
    const mandatory = !!input && requiredInput(input)
    const choices = mandatory ? [input] : field.choices.filter(item => item === input || !selected.has(item.id))
    return { ...field, input, current, choices, required: mandatory || (field.required && selected.size === 1),
      removeGroup: mandatory && !field.required && input.id === field.choices.find(requiredInput)?.id }
  })
  return { fields, optional, tooLarge }
}

export function operationFields(option: Option, operation: Operation) {
  const inputs = operationInputs(option, operation)
  return inputs?.tooLarge ? undefined : inputs?.fields
}

// 比较使用标量类型。赋给整数参数时，来源还必须保证每个可能值都是整数。
export function integerSource(type: Record<string, unknown>): boolean {
  return type.type === 'enum' ? sourceMatchesType({ type: 'integer' }, type)
    : ['byte', 'short', 'int', 'integer', 'long', 'bigint'].includes(String(type.type))
}

export function acceptsReading(field: ObjectPropertyMetadata, reading?: Reading) {
  if (!reading || field.expands?.reference || field.valueType.type === 'enum' || sourceScalarType(field.valueType) !== reading.type) return false
  if (integerSource(field.valueType) && !reading.integer) return false
  return (reading.unit || '') === (field.valueType.unit || '')
}

export function matchesOperation(operation: Operation, options: Option[], reading?: Reading, reliable = false) {
  const option = options.find(item => item.provider === operation.provider && item.capability === operation.capability)
  if (!option || (reliable && !option.reliable)) return false
  const fields = operationFields(option, operation)
  return !!fields && operation.args.every((arg, index) => matchesArgument(arg, fields[index].input, reading, fields[index].current))
}

/** 字段路径在来源内唯一。不同事件或指标即使共用路径、类型和单位也不能互相代替。 */
export function sameReading(saved: Reading, current: Reading) {
  return saved.id === current.id && isEqual(readingOrigin(saved), readingOrigin(current))
    && isEqual(saved.path, current.path) && saved.type === current.type && (saved.unit || '') === (current.unit || '')
}

export function matchesArgument(arg: Argument, field?: ObjectPropertyMetadata, reading?: Reading, current?: ObjectReference) {
  if (!field || arg.referenceType !== field.expands?.reference?.targetType) return false
  if (field.expands?.reference?.matchCurrent && (!current || arg.value !== current.id || arg.referenceType !== current.type)) return false
  if (arg.reading) return !!reading && sameReading(arg.reading, reading) && acceptsReading(field, reading)
  // 无单位快照的旧配置仍可编辑。已记录的单位不能被当前元数据静默改写。
  if (arg.unit && arg.unit !== field.valueType.unit) return false
  return matchesValue(arg.value, field)
}

function matchesScale(value: number, scale: number) {
  const [digits, exponent] = String(value).split('e')
  return (digits.split('.')[1]?.length || 0) - Number(exponent || 0) <= scale
}

export function matchesValue(value: unknown, field: ObjectPropertyMetadata) {
  const spec = field.valueType
  if (!scalar(value, spec.type) || typeof value !== sourceScalarType(spec) || value === '') return false
  if (typeof value === 'string' && !value.trim() && (field.expands?.reference || requiredInput(field))) return false
  if (spec.type === 'enum') return spec.elements?.some(item => item.value === value)
  if (typeof value === 'number') {
    if (typeof spec.scale === 'number' && !matchesScale(value, spec.scale)) return false
    return (spec.min == null || value >= Number(spec.min)) && (spec.max == null || value <= Number(spec.max))
  }
  return true
}
