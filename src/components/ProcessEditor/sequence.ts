import { selectionTargetType } from '@jetlinks-web-core/components/RelationSelector/path'
import { isSourceNumber, type SourceScalarType } from '@jetlinks-web-core/data-capability/sourceSchema'
import { isEqual } from 'lodash-es'
import type { ObjectReference } from '../../object-capability/types'
import type { ObjectSpec, RelationSpec } from '../RelationSelector/types'

export const PROCESS_EXECUTOR = 'thing-process'
export const LEGACY_AUTOMATION = 'scene:automatable'

type Scalar = number | boolean | string
export type ScalarType = SourceScalarType
export interface Reading {
  id: string
  name: string
  path: string[]
  origin?: string[]
  type: ScalarType
  unit?: string
  integer?: boolean
  /** @deprecated 旧宿主的来源标签，新配置统一使用 origin。 */
  eventId?: string
  /** @deprecated 旧宿主的来源标签，新配置统一使用 origin。 */
  configId?: string
}
export interface Argument {
  path: string[]
  name: string
  unit?: string
  valueLabel?: string
  referenceType?: string
  value?: Scalar
  reading?: Reading
}
export type OperationTarget = ObjectReference & { related?: RelationSpec; relationNames?: string[]; subjectKey?: string; subjectTypeKey?: string }
export const SUBJECT = '$subject'
export const subjectKey = (target: { subjectKey?: string }) => target.subjectKey || 'sourceId'
export const targetSpec = ({ type, id, related }: OperationTarget): ObjectSpec => ({
  objectType: type, objectId: id, ...(related ? { related } : {}),
})
export interface Operation {
  target: OperationTarget
  provider: string
  capability: string
  name: string
  args: Argument[]
  completion?: 'accepted'
  // 只用于复核已保存的旧步骤。生成新模板时始终使用 requireAutomation。
  legacyAutomation?: true
}
// ProcessTemplateCompiler 的默认预算包含根作用域、正常结束和各个超时出口。
export const MAX_DEPTH = 16
export const MAX_NODES = 256
interface TestInput {
  target: OperationTarget
  provider: string
  property: string
  name: string
  type: ScalarType
  unit?: string
  updates?: Record<string, unknown>
  maxAgeMillis: number
  operator: string
  value: Scalar
  valueLabel?: string
}
export type Control = TestInput & (
  | { kind: 'branch'; whenTrue: Step[]; whenFalse: Step[] }
  | { kind: 'wait'; stableMillis: number; timeoutMillis: number; fresh?: boolean }
)
export type Step = Operation | Control
export const operators = (type: ScalarType) => type === 'number' ? ['eq', 'ne', 'gt', 'ge', 'lt', 'le'] : ['eq', 'ne']
export const validDuration = (ms: unknown): ms is number => typeof ms === 'number' && Number.isSafeInteger(ms) && ms > 0
export function validTiming(stable: unknown, timeout: unknown) {
  return validDuration(timeout) && (stable === 0 || (validDuration(stable) && stable <= timeout))
}

export function flatten(steps: Step[]): Step[] {
  return steps.flatMap((step): Step[] => 'kind' in step && step.kind === 'branch'
    ? [step, ...flatten(step.whenTrue), ...flatten(step.whenFalse)] : [step])
}

type Dictionary = Record<string, unknown>
const record = (value: unknown): value is Dictionary => !!value && typeof value === 'object' && !Array.isArray(value)
// 与 SpelExpressionCompiler 的字面量上限一致，编码和编辑使用同一约束。
export const scalar = (value: unknown, type?: unknown): value is Scalar =>
  (typeof value === 'number' && isSourceNumber(value, type)) || typeof value === 'boolean' || (typeof value === 'string' && value.length <= 512)
const nonBlank = (value: unknown): value is string => typeof value === 'string' && !!value.trim()
export const validFieldKey = (key: unknown): key is string =>
  nonBlank(key) && !['__proto__', 'constructor', 'prototype'].includes(key)
export const argumentId = (step: string, position: number) => step + '_arg' + position
const expression = (root: Dictionary) => ({ version: 1, root })

/** 顺序动作宿主保留原入口，不把分支摊平为无条件动作。 */
export function sequenceAction(operations: Operation[], reliable?: boolean, validForMillis?: number, templateId = 'process-actions') {
  return processAction(operations, reliable, validForMillis, templateId)
}

export function processAction(steps: Step[], reliable?: boolean, validForMillis?: number, templateId = 'process-actions') {
  return encodeProcess(steps, reliable, validForMillis, templateId, false)
}

function encodeProcess(steps: Step[], reliable: boolean | undefined, validForMillis: number | undefined, templateId: string, legacyNames: boolean) {
  const operations = flatten(steps)
  const inputs: Dictionary = {}, sources: Dictionary = {}
  const actions: Dictionary = {}, bindings: Dictionary = {}, parameters: Dictionary = {}, defaults: Dictionary = {}
  const labels: Dictionary = {}, targets: Record<string, ObjectSpec> = {}
  const current = operations.find(step => step.target.id === SUBJECT)?.target
  const subject = current ? expression({ type: 'object', entries: {
    type: current.subjectTypeKey ? { type: 'reference', id: 'data', path: [current.subjectTypeKey] }
      : { type: 'literal', valueType: 'string', value: current.type },
    id: { type: 'reference', id: 'data', path: [subjectKey(current)] },
  } }) : undefined
  const aliases = new Map<string, string>()
  let serial = 0
  function encode(list: Step[]): Dictionary[] {
    let previous: string | undefined
    return list.map(step => {
      const id = 'step' + ++serial
      const prior = previous
      previous = undefined
      if (!('kind' in step)) {
        previous = id
        return action(step, id)
      }
      const { target, name, property, provider, unit, type, operator, value, valueLabel, updates, maxAgeMillis } = step
      const configuration = { providerId: provider, property, ...(updates && { updates }),
        ...(target.related && { object: { objectType: target.type, related: target.related } }) }
      const source = { provider: 'objects', sourceType: 'property', subject: { type: target.type, id: target.id }, configuration }
      // 同一来源和有效期共用一个观测，避免分支与等待分别读取或订阅。
      const key = JSON.stringify([source, legacyNames ? name : undefined, type, unit, maxAgeMillis])
      const alias = aliases.get(key) || 'input' + serial
      aliases.set(key, alias)
      sources[alias] = { member: alias, source, maxAgeMillis }
      const input = inputs[alias] ??= { name, type, ...(unit && { unit }) }
      labels[id] = { ...targetLabel(target), ...(record(input) && input.name !== name && { inputName: name }), ...(valueLabel && { valueLabel }) }
      const condition = { expression: expression({ type: 'binary', operator,
        left: { type: 'reference', id: alias, path: [] },
        right: { type: 'literal', valueType: type === 'number' ? 'double' : type, value },
      }) }
      if (step.kind === 'branch') return { type: 'branch', id, condition, whenTrue: encode(step.whenTrue), whenFalse: encode(step.whenFalse) }
      if (step.fresh && !prior) throw new Error('Missing preceding action')
      return { type: 'wait', id, condition, stableMillis: step.stableMillis, timeoutMillis: step.timeoutMillis,
        ...(step.fresh && { afterAction: prior }), onTimeout: [{ type: 'end', id: id + '_timeout', outcome: 'failed' }] }
    })
  }
  function targetLabel(target: OperationTarget) {
    return { target: target.name || '', ...(target.related && target.relationNames?.length && { relationNames: target.relationNames }) }
  }
  function action(operation: Operation, id: string) {
    const types: Dictionary = {}, args: Dictionary = {}
    const target = operation.target
    if (target.related) targets[id] = targetSpec(target)
    bindings[id] = {
      provider: 'object', ...(!target.related ? { object: { type: target.type, id: target.id } } : {}),
      capability: operation.capability, parameters: { memberProvider: operation.provider },
    }
    const members = new Map<string, Dictionary>()
    const multiple = new Set<string>()
    for (const [position, arg] of operation.args.entries()) {
      const [key, child] = arg.path
      if (!arg.path.every(validFieldKey) || arg.path.length < 1 || arg.path.length > 2) throw new Error('Invalid argument path')
      const type = arg.reading?.type || typeof arg.value
      let node: Dictionary
      if (arg.reading) {
        const param = argumentId(id, position)
        defaults[param] = type === 'number' ? 0 : type === 'boolean' ? false : ''
        parameters[param] = expression({ type: 'reference', id: 'data', path: [...arg.reading.path] })
        node = { type: 'reference', id: param, path: [] }
      } else {
        if (!scalar(arg.value)) throw new Error('Invalid operation argument')
        node = { type: 'literal', valueType: type === 'number' ? 'double' : type, value: arg.value }
      }
      if (!child) {
        if (Object.hasOwn(args, key)) throw new Error('Duplicate operation argument')
        types[key] = type
        args[key] = expression(node)
        continue
      }
      let entries = members.get(key)
      if (!entries) {
        if (Object.hasOwn(args, key)) throw new Error('Conflicting operation argument')
        entries = {}
        members.set(key, entries)
        types[key] = 'object'
        args[key] = expression({ type: 'object', entries })
      } else multiple.add(key)
      if (Object.hasOwn(entries, child)) throw new Error('Duplicate operation member')
      entries[child] = node
    }
    labels[id] = {
      ...targetLabel(target),
      fields: operation.args.map(arg => ({
        parameter: arg.path[0], name: arg.name,
        ...(multiple.has(arg.path[0]) && { member: arg.path[1] }),
        ...(arg.referenceType && { referenceType: arg.referenceType }),
        ...(!arg.reading && arg.unit && { unit: arg.unit }),
        ...(!arg.reading && arg.valueLabel && { valueLabel: arg.valueLabel }),
        ...(arg.reading && {
          source: arg.reading.name, unit: arg.reading.unit || '',
          ...readingLabel(arg.reading),
          ...(arg.reading.integer && { integer: true }),
        }),
      })),
    }
    actions[id] = { name: operation.name, parameters: types, completion: operation.completion || 'completed', requireAutomation: true }
    return { type: 'action', id, action: id, arguments: args, timeoutMillis: 30000 }
  }
  const body = encode(steps)
  const template = {
    id: templateId, version: '1', name: operations.map(item => item.name).join(' → '), mode: 'once',
    inputs, actions, parameters: defaults,
    root: { type: 'scope', id: 'root', body: [...body, { type: 'end', id: 'done', outcome: 'completed' }] },
  }
  return {
    type: PROCESS_EXECUTOR, options: { labels },
    config: { operation: 'execute', template, actions: bindings, parameters, ...(Object.keys(sources).length && { inputs: sources }),
      ...(subject ? { subject } : {}), ...(Object.keys(targets).length ? { targets } : {}), ...(reliable === undefined ? {} : { reliable }), ...(reliable && validForMillis !== undefined ? { validForMillis } : {}) },
  } as const
}

// 兼容既有宿主和已保存的标签。新宿主只需提供不透明的来源标识。
export function readingOrigin(reading: Reading) {
  return reading.origin ?? (reading.configId ? ['metric', reading.configId] : reading.eventId ? ['event', reading.eventId] : undefined)
}
function readingLabel({ id, path, origin, eventId, configId }: Reading) {
  return {
    field: { id, path: [...path], ...(origin && { origin: [...origin] }) },
    ...(!origin && eventId && { eventId }),
    ...(!origin && configId && { configId, outputId: id }),
  }
}
function legacyField(label: Dictionary, path: unknown[]): Dictionary | undefined {
  if (label.field !== undefined) return
  return label.configId !== undefined
    ? { id: label.outputId, path: ['value'] }
    : { id: path[1], path: [label.eventId ? 'data' : 'properties', path[1]] }
}

/** 只接受能逐字段往返的模板。高级分支、回调、未知参数或其他执行模式交还原入口。 */
export function readSequence(config: unknown, options: unknown): Operation[] | undefined {
  const steps = readProcess(config, options)
  if (steps?.every((step): step is Operation => !('kind' in step))) return steps
}

export function readProcess(config: unknown, options: unknown): Step[] | undefined {
  if (!record(config) || !record(config.template) || !record(config.actions) || !record(config.parameters)) return
  if (config.reliable !== undefined && typeof config.reliable !== 'boolean') return
  const validity = config.validForMillis
  if (validity !== undefined && (!config.reliable || typeof validity !== 'number' || !Number.isSafeInteger(validity) || validity < 1)) return
  const { template, actions, parameters } = config
  const targets = config.targets === undefined ? {} : config.targets
  if (!record(targets)) return
  if (!record(template.root) || !Array.isArray(template.root.body) || !record(template.actions) || !record(template.parameters)) return
  if (!record(options) || !record(options.labels)) return
  const declarations = { ...template.actions }
  const subject = config.subject, labelsById = options.labels, inputBindings = config.inputs, inputs = template.inputs
  const actionDeclarations = template.actions, defaults = template.parameters, targetMap = targets
  function readTarget(root: unknown, related: unknown, labels: Dictionary) {
    if (!record(root) || !nonBlank(root.type) || !nonBlank(root.id)) return
    const target: OperationTarget = { type: root.type, id: root.id, name: typeof labels.target === 'string' ? labels.target : '' }
    if (root.id === SUBJECT) {
      if (!record(subject) || !record(subject.root) || !record(subject.root.entries)) return
      const { type, id } = subject.root.entries
      if (!record(type) || !record(id) || !Array.isArray(id.path) || !validFieldKey(id.path[0])) return
      if (type.type === 'reference' && Array.isArray(type.path) && validFieldKey(type.path[0])) target.subjectTypeKey = type.path[0]
      else if (type.value !== root.type) return
      if (id.path[0] !== 'sourceId') target.subjectKey = id.path[0]
    }
    if (related !== undefined) {
      if (!selectionTargetType(related)) return
      target.related = related as RelationSpec
      if (Array.isArray(labels.relationNames) && labels.relationNames.every(nonBlank)) target.relationNames = labels.relationNames
    }
    return target
  }
  function readAction(step: Dictionary & { id: string }, labels: Dictionary): Operation | undefined {
    if (!record(step.arguments)) return
    const binding = actions[step.id], declaration = actionDeclarations[step.id]
    if (!record(binding) || !record(binding.parameters) || !record(declaration)
      || !Array.isArray(labels.fields) || !nonBlank(declaration.name)
      || !nonBlank(binding.parameters.memberProvider) || !nonBlank(binding.capability)) return
    // 只迁移旧编辑器生成的精确约束，保留其他字段参与完整回编校验。
    const legacyAutomation = !('requireAutomation' in declaration) && isEqual(declaration.semanticTypes, [LEGACY_AUTOMATION])
    if (legacyAutomation) {
      const current: Dictionary = { ...declaration, requireAutomation: true }
      delete current.semanticTypes
      declarations[step.id] = current
    }
    const spec = targetMap[step.id]
    const root = spec === undefined ? binding.object : record(spec) && !binding.object && record(spec.related)
      ? { type: spec.objectType, id: spec.objectId } : undefined
    const target = readTarget(root, record(spec) ? spec.related : undefined, labels)
    if (!target) return
    // 数据库可以重排 JSON 对象的键。按保存时的参数顺序取值，避免把字段名套到另一项的值上。
    const args: Argument[] = []
    const seen = new Set<string>()
    for (const label of labels.fields) {
      if (!record(label) || !nonBlank(label.name) || !validFieldKey(label.parameter)) return
      const key = label.parameter
      const expr = step.arguments[key]
      if (!record(expr) || !record(expr.root)) return
      let node = expr.root
      const path = [key]
      if (node.type === 'object') {
        if (!record(node.entries)) return
        // 旧单成员标签没有 member。多个成员始终按标识取值，不依赖 JSON 键顺序。
        const keys = Object.keys(node.entries)
        const child = label.member === undefined && keys.length === 1 ? keys[0] : label.member
        if (!validFieldKey(child)) return
        const nested = node.entries[child]
        if (!record(nested)) return
        path.push(child)
        node = nested
      } else if (label.member !== undefined) return
      const identity = JSON.stringify(path)
      if (seen.has(identity)) return
      seen.add(identity)
      if (node.type === 'literal' && scalar(node.value)) args.push({
        name: label.name, path, value: node.value,
        ...(nonBlank(label.referenceType) && { referenceType: label.referenceType }),
        ...(nonBlank(label.unit) && { unit: label.unit }),
        ...(nonBlank(label.valueLabel) && { valueLabel: label.valueLabel }),
      })
      else if (node.type === 'reference' && nonBlank(node.id)) {
        const param = parameters[node.id], value = defaults[node.id]
        if (!record(param) || !record(param.root) || !Array.isArray(param.root.path)
          || !scalar(value) || !nonBlank(label.source)) return
        const field = label.field
        const saved = record(field) ? field : legacyField(label, param.root.path)
        if (!saved || !nonBlank(saved.id) || !Array.isArray(saved.path) || !saved.path.length
          || !saved.path.every(validFieldKey) || !isEqual(saved.path, param.root.path)) return
        const origin = saved.origin
        if (origin !== undefined && (!Array.isArray(origin) || !origin.length || !origin.every(nonBlank))) return
        if (label.configId !== undefined && (!nonBlank(label.configId) || label.outputId !== saved.id || origin)) return
        if (label.eventId !== undefined && (!nonBlank(label.eventId) || label.configId || origin)) return
        const reading: Reading = { id: saved.id, path: saved.path, name: label.source, type: typeof value as ScalarType,
          unit: typeof label.unit === 'string' ? label.unit : '' }
        if (label.integer === true && reading.type === 'number') reading.integer = true
        if (origin) reading.origin = origin
        if (nonBlank(label.eventId)) reading.eventId = label.eventId
        if (nonBlank(label.configId)) reading.configId = label.configId
        args.push({ name: label.name, path, reading })
      } else return
    }
    return {
      target,
      provider: binding.parameters.memberProvider, capability: binding.capability, name: declaration.name, args,
      ...(legacyAutomation && { legacyAutomation: true as const }),
      ...(declaration.completion === 'accepted' ? { completion: 'accepted' as const } : {}),
    }
  }
  let count = 2
  function decode(body: unknown, depth = 1): Step[] | undefined {
    if (!Array.isArray(body) || depth > MAX_DEPTH) return
    const steps: Step[] = []
    for (const row of body) {
      if (!record(row) || !nonBlank(row.id) || ++count > MAX_NODES) return
      const labels = labelsById[row.id]
      if (!record(labels)) return
      if (row.type === 'action') {
        const step = readAction({ ...row, id: row.id }, labels)
        if (!step) return
        steps.push(step)
        continue
      }
      if (!record(row.condition) || !record(row.condition.expression) || !record(row.condition.expression.root)) return
      const { left, operator, right } = row.condition.expression.root
      if (!record(left) || !nonBlank(left.id) || !record(right) || !record(inputBindings) || !record(inputs)) return
      const binding = inputBindings[left.id], input = inputs[left.id]
      if (!record(input) || !nonBlank(input.name) || !record(binding) || !validDuration(binding.maxAgeMillis)
        || !record(binding.source) || !record(binding.source.configuration)) return
      const { providerId, property, object, updates } = binding.source.configuration
      const target = readTarget(binding.source.subject, record(object) ? object.related : undefined, labels)
      const { type, unit } = input
      if (!target || !nonBlank(providerId) || !nonBlank(property) || (type !== 'number' && type !== 'boolean' && type !== 'string')
        || !nonBlank(operator) || !operators(type).includes(operator) || !scalar(right.value) || typeof right.value !== type) return
      const test: TestInput = { target, provider: providerId, property, name: nonBlank(labels.inputName) ? labels.inputName : input.name, type, operator, value: right.value,
        maxAgeMillis: binding.maxAgeMillis, ...(record(updates) && { updates }), ...(nonBlank(unit) && { unit }),
        ...(nonBlank(labels.valueLabel) && { valueLabel: labels.valueLabel }) }
      if (row.type === 'branch') {
        const whenTrue = decode(row.whenTrue, depth + 1), whenFalse = decode(row.whenFalse, depth + 1)
        if (!whenTrue || !whenFalse) return
        steps.push({ ...test, kind: 'branch', whenTrue, whenFalse })
      } else if (row.type === 'wait' && ++count <= MAX_NODES && depth < MAX_DEPTH && typeof row.stableMillis === 'number'
        && validDuration(row.timeoutMillis) && validTiming(row.stableMillis, row.timeoutMillis)) {
        if (row.afterAction !== undefined && (!steps.length || 'kind' in steps[steps.length - 1])) return
        steps.push({ ...test, kind: 'wait', stableMillis: row.stableMillis, timeoutMillis: row.timeoutMillis,
          ...(row.afterAction !== undefined && { fresh: true }) })
      } else return
    }
    return steps
  }
  const operations = decode(template.root.body.slice(0, -1))
  const normalized = { ...config, template: { ...template, actions: declarations } }
  if (!operations?.length || !nonBlank(template.id)) return
  if (isEqual(processAction(operations, config.reliable, validity, template.id).config, normalized)) return operations
  // 旧模板按显示名分配输入。仅接受旧编码器能完整重建的模板，其他执行差异仍为只读。
  if (record(inputs) && Object.keys(inputs).length > 1
    && isEqual(encodeProcess(operations, config.reliable, validity, template.id, true).config, normalized)) return operations
}
