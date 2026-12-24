import { selectionTargetType } from '../RelationSelector/path'
import { objectMemberPresentation } from '../../object-capability/presentations'
import type { ObjectPresentation } from '../../types/object-presentation'
import { SUBJECT, type Operation, type OperationTarget, type Step } from './sequence'

type Translate = (key: string, values?: Record<string, unknown>) => string
export type Word = 'target' | 'action' | number | `field:${number}`
export type Part = { text: string; edit?: Word }
export type UnitLabel = (id: string) => string | undefined
type Registry = Map<string, ObjectPresentation>

export function targetText(target: OperationTarget | undefined, t: Translate, subjectName?: string) {
  if (!target) return t('components.ProcessEditor.target')
  const name = target.id === SUBJECT ? subjectName || t('components.ProcessEditor.it') : target.name || target.id || t('components.ProcessEditor.target')
  if (!target.related) return name
  if (!target.relationNames?.length) return t('components.ProcessEditor.relatedTarget', { name })
  const path = target.id === SUBJECT && !subjectName ? target.relationNames : [name, ...target.relationNames]
  return path.join(' › ')
}

// Only substitute known words once. A presentation must never hide an input or alter its binding.
function interpolate(sentence: string, words: Map<string, Part>, required: Set<string>) {
  const parts: Part[] = []
  const seen = new Set<string>()
  for (const token of sentence.split(/(\{[^{}]+\})/)) {
    if (!token) continue
    if (!token.includes('{') && !token.includes('}')) {
      parts.push({ text: token })
      continue
    }
    const word = words.get(token)
    if (!word || seen.has(token)) return
    parts.push(word)
    seen.add(token)
  }
  if ([...required].every(key => seen.has(key))) return parts
}

export function actionPresentation(target: OperationTarget, action: Pick<Operation, 'provider' | 'capability'>, registry?: Registry) {
  const type = target.related ? selectionTargetType(target.related) : target.type
  return type && registry ? objectMemberPresentation({
    type, kind: 'action', providerId: action.provider, id: action.capability,
  }, registry) : undefined
}

function argumentText(arg: Omit<Operation['args'][number], 'path'>, t: Translate, unitLabel?: UnitLabel) {
  const unit = arg.unit && (unitLabel?.(arg.unit) || arg.unit)
  return arg.reading ? t('components.ProcessEditor.current', { name: arg.reading.name })
    : arg.value === undefined ? t('components.ProcessEditor.fill')
      : arg.valueLabel || (typeof arg.value === 'boolean' ? t('components.ProcessEditor.' + arg.value)
        : arg.value === '' ? '“”' : [arg.value, unit].filter(item => item !== undefined && item !== '').join(' '))
}

export function operationParts(step: Operation, t: Translate, registry?: Registry, unitLabel?: UnitLabel, subjectName?: string): Part[] {
  const member = actionPresentation(step.target, step, registry)
  const words = new Map<string, Part>([
    ['{target}', { text: targetText(step.target, t, subjectName), edit: 'target' }],
    ['{action}', { text: step.name, edit: 'action' }],
  ])
  const required = new Set(words.keys())
  const fallback = [t('components.ProcessEditor.phrase', { target: '{target}', action: '{action}' })]
  const extra: string[] = []
  step.args.forEach((arg, index) => {
    // 来源语句定位首个成员，其余成员按编辑顺序续写。占位符不拼接成员路径。
    const repeated = words.has('{value:' + arg.path[0] + '}')
    const field = repeated ? '{field#' + index + '}' : '{field:' + arg.path[0] + '}'
    const value = repeated ? '{value#' + index + '}' : '{value:' + arg.path[0] + '}'
    const text = argumentText(arg, t, unitLabel)
    words.set(field, { text: arg.name, edit: arg.path.length > 1 ? `field:${index}` : undefined })
    words.set(value, { text, edit: index })
    required.add(value)
    if (arg.path.length > 1) required.add(field)
    const clause = t('components.ProcessEditor.clause', { field, value })
    fallback.push(clause)
    if (repeated) extra.push(clause)
  })
  const sentence = member?.sentence?.()
  if (typeof sentence === 'string') {
    const custom = new Map(words)
    custom.set('{action}', { text: member?.verb?.() || member?.label?.() || step.name, edit: 'action' })
    const parts = interpolate(sentence + extra.join(''), custom, required)
    if (parts) return parts
  }
  return interpolate(fallback.join(''), words, required) || [...words.values()]
}

/** 多成员共用动作标题。行号始终对应原始输入，切换语言或编辑状态不重排。 */
export function operationRows(step: Operation, t: Translate, registry?: Registry, unitLabel?: UnitLabel, subjectName?: string): Part[][] {
  if (step.args.length < 2 || !step.args.some(arg => arg.path.length > 1)) {
    return [operationParts(step, t, registry, unitLabel, subjectName)]
  }
  const header: Part[] = [
    { text: targetText(step.target, t, subjectName), edit: 'target' },
    { text: ' · ' },
    { text: actionPresentation(step.target, step, registry)?.label?.() || step.name, edit: 'action' },
  ]
  return [header, ...step.args.map((arg, index): Part[] => [
    { text: arg.name, edit: arg.path.length > 1 ? `field:${index}` : undefined },
    { text: argumentText(arg, t, unitLabel), edit: index },
  ])]
}

export function operationText(step: Operation, t: Translate, registry?: Registry, unitLabel?: UnitLabel, subjectName?: string) {
  return operationParts(step, t, registry, unitLabel, subjectName).map(part => part.text).join('')
}

/** 保留条件的作用域，摘要不能把互斥分支描写成依次执行的动作。 */
export function processText(steps: Step[], t: Translate, registry?: Registry, unitLabel?: UnitLabel,
  display?: { labels: ReadonlyMap<Step, Step>; subjectName?: string }): string {
  const word = (id: string) => t('components.ProcessEditor.' + id)
  return steps.map(original => {
    const step = display?.labels.get(original) || original
    if (!('kind' in step)) return operationText(step, t, registry, unitLabel, display?.subjectName)
    const test = t('components.ProcessEditor.comparison', {
      operator: word(step.operator), value: argumentText(step, t, unitLabel),
    })
    const text = t('components.ProcessEditor.conditionText', {
      prefix: word(step.kind), target: targetText(step.target, t, display?.subjectName), property: step.name, test,
    })
    if (step.kind === 'wait') return text
    const branch = (list: Step[]): string => processText(list, t, registry, unitLabel, display)
    return [text, word('then'), branch(step.whenTrue), ...(step.whenFalse.length ? [word('whenFalse'), branch(step.whenFalse)] : [])].join(' ')
  }).join(word('next'))
}
