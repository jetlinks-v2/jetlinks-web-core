import { selectionTargetType } from '../RelationSelector/path'
import { objectMemberPresentation } from '../../object-capability/presentations'
import type { ObjectPresentation } from '../../types/object-presentation'
import { SUBJECT, type Operation, type OperationTarget } from './sequence'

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
    const unit = arg.unit && (unitLabel?.(arg.unit) || arg.unit)
    const text = arg.reading ? t('components.ProcessEditor.current', { name: arg.reading.name })
      : arg.value === undefined ? t('components.ProcessEditor.fill')
        : arg.valueLabel || (typeof arg.value === 'boolean' ? t('components.ProcessEditor.' + arg.value)
          : arg.value === '' ? '“”' : [arg.value, unit].filter(item => item !== undefined && item !== '').join(' '))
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
    custom.set('{action}', { text: member?.label?.() || step.name, edit: 'action' })
    const parts = interpolate(sentence + extra.join(''), custom, required)
    if (parts) return parts
  }
  return interpolate(fallback.join(''), words, required) || [...words.values()]
}

export function operationText(step: Operation, t: Translate, registry?: Registry, unitLabel?: UnitLabel, subjectName?: string) {
  return operationParts(step, t, registry, unitLabel, subjectName).map(part => part.text).join('')
}
