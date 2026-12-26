import { eventProperties, fieldRequirement, type EventFields, type MappingMember } from './modelMapping'
import type { ObjectPropertyMetadata, ObjectValueType } from './types'
import { valueFieldName } from './valueDisplay'

/** 只在来源和目标的单位一致时允许同类型或无损数值拓宽。其余约束交给保存接口。 */
function compatible(target: ObjectValueType, source: ObjectValueType) {
  return (target.unit ?? '') === (source.unit ?? '') && (target.type === source.type
    || (target.type === 'long' && source.type === 'int')
    || (target.type === 'double' && (source.type === 'int' || source.type === 'float')))
}

type SourceField = { path: string[]; value: string; label: string; type: ObjectValueType }

function sourceFields(fields: ObjectPropertyMetadata[], locale: string, parent: string[] = [], parents: string[] = []): SourceField[] {
  return fields.flatMap(field => {
    const path = [...parent, field.id]
    const names = [...parents, valueFieldName(field, locale)]
    const type = field.valueType
    return [{ path, value: JSON.stringify(path), label: names.join(' / '), type },
      ...sourceFields(type.properties ?? [], locale, path, names)]
  })
}

/** 同一批候选中每个来源只展开一次，路径段保留字段标识中的点和斜线。 */
export function createEventFieldRows(locale: string) {
  const sources = new Map<MappingMember, SourceField[]>()
  return (target: MappingMember, source: MappingMember) => {
    let fields = sources.get(source)
    if (!fields) {
      fields = sourceFields(eventProperties(source), locale)
      sources.set(source, fields)
    }
    return eventFieldRows(target, fields, locale)
  }
}

function eventFieldRows(target: MappingMember, fields: SourceField[], locale: string) {
  return eventProperties(target).map(field => {
    const options = fields.filter(option => compatible(field.valueType, option.type))
    return {
      id: field.id,
      label: valueFieldName(field, locale),
      required: fieldRequirement(field).required,
      options,
      // 仅沿用同一层的同标识字段，嵌套路径由用户确认。
      initial: options.find(option => option.path.length === 1 && option.path[0] === field.id)?.path,
    }
  })
}

export function initialEventFields(rows: ReturnType<typeof eventFieldRows>): EventFields {
  return Object.fromEntries(rows.flatMap(row => row.initial ? [[row.id, row.initial]] : []))
}
