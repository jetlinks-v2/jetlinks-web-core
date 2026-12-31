import { randomString } from '../utils/shared/util'
import { objectCapabilitiesApi } from './api'
import { instanceFunctionKind, mappingMemberKind } from './metadata'
import { objectUsageKey } from './usages'
import { canMapEventFields, type createEventFieldRows } from './eventFieldMapping'
import {
  readMapping, readMappingCatalog, readMappingModel, matchesMember, needsEventFields, sameFields, sameMappingSource, saveMapping, targetMatch, templateTargets,
  type Binding, type Mapping, type MappingMember, type MappingRequest, type MappingSourceReference, type SourceLink, type TemplateMapping,
} from './modelMapping'
import type { ObjectModel, ObjectPropertyMetadata, ObjectProviderModel, ObjectReference, ObjectValueType } from './types'
export { targetMatch, templateTargets } from './modelMapping'

export type SourceRelation = { relationId: string; mappingKinds: readonly string[] }
export type SourceCatalog = {
  source: MappingSourceReference
  choices: MappingMember[]
  templates: Binding[]
  incomplete?: boolean
}
export type EditorProps = {
  request: MappingRequest
  subject: ObjectReference
  businessTypeId: string
  modelRevision: number
  model?: ObjectModel
  providers?: ObjectProviderModel[]
  template?: boolean
  relations?: readonly SourceRelation[]
  selectedSource?: MappingSourceReference
}
const root = '/relation/type-bindings'
const path = (source: ObjectReference, type: string) =>
  root + '/' + [source.type, source.id, type].map(encodeURIComponent).join('/')

export const sourceOf = (row: { objectType: string; objectId: string }): ObjectReference => ({ type: row.objectType, id: row.objectId })
export const sourceKey = (row: { objectType: string; objectId: string }) => objectUsageKey(sourceOf(row))

function canFix(type?: ObjectValueType) {
  const item = type?.type === 'array' ? type.elementType : type
  if (!item) return false
  if (item.type === 'enum') return !item.multi && !!item.elements?.length
  return ['byte', 'short', 'int', 'long', 'float', 'double', 'boolean', 'string'].includes(item.type)
}

// 只固定来源多出的字段。其余字段仍须按目标声明的顺序、标识和类型传入。
function extraInputs(target: MappingMember, source: MappingMember) {
  if (target.ref.kind !== 'action' || source.ref.kind !== 'action') return
  const expected = 'inputs' in target.metadata ? target.metadata.inputs ?? [] : []
  const actual = 'inputs' in source.metadata ? source.metadata.inputs ?? [] : []
  const passed = new Set(expected.map(field => field.id))
  if (new Set(actual.map(field => field.id)).size !== actual.length ||
    !sameFields(expected, actual.filter(field => passed.has(field.id)))) return
  const extra = actual.filter(field => !passed.has(field.id))
  if (extra.every(field => field.id?.trim() && canFix(field.valueType))) return extra
}

export function fixedInputFields(target: MappingMember, source: MappingMember): ObjectPropertyMetadata[] {
  return extraInputs(target, source) ?? []
}

export function compatible(target: MappingMember, candidate: MappingMember, fields?: ReturnType<typeof createEventFieldRows>) {
  if (target.ref.kind === 'action') return extraInputs(target, candidate) !== undefined
  return matchesMember(target, candidate) && (!needsEventFields(target, candidate) ||
    (!!fields && canMapEventFields(fields(target, candidate))))
}

export function completeFixedInputs(fields: ObjectPropertyMetadata[], values: Record<string, unknown> = {}) {
  const present = (value: unknown) => typeof value === 'boolean' || (typeof value === 'string' && !!value.trim()) || Number.isFinite(value)
  return Object.keys(values).length === fields.length && fields.every(({ id, valueType }) => {
    const value = values[id]
    if (!Object.prototype.hasOwnProperty.call(values, id)) return false
    return valueType.type === 'array'
      ? Array.isArray(value) && value.length > 0 && value.every(present)
      : !Array.isArray(value) && present(value)
  })
}

// 产品声明指向未来实例的公开来源。不能把产品自身的 providerId 或产品 ID 写入模板。
export function templateChoices(providers: ObjectProviderModel[]): MappingMember[] {
  return providers.flatMap(({ metadata, name, status }) => {
    if (status === 'unavailable') return []
    const choices: MappingMember[] = []
    // 旧产品只声明了实例动作来源，显式查询和对象创建入口不能作为实例动作。
    const actions = metadata.functions?.filter(item => item.expands?.functionKind == null
      ? item.expands?.objectCreate == null : instanceFunctionKind(item) === 'action')
    for (const [expected, group] of [['property', metadata.properties], ['action', actions], ['event', metadata.events]] as const) {
      for (const item of group ?? []) {
        const ref = item.expands?.templateMemberSource as TemplateMapping['source'] | undefined
        const kind = ref && mappingMemberKind(ref.kind)
        if (!ref?.objectType || !ref.providerId || !ref.memberId || kind !== expected) continue
        choices.push({
          ref: { type: ref.objectType, providerId: ref.providerId, kind, id: ref.memberId },
          name: item.name || item.id, sourceName: name, metadata: item,
        })
      }
    }
    return choices
  })
}

export function editTemplate(rows: TemplateMapping[], target: MappingMember, selected?: MappingMember, fixedInputs?: Record<string, unknown>) {
  const current = rows.find(row => targetMatch(row, target))
  if (!selected) return rows.filter(row => row !== current)
  const { type: objectType, id: memberId, kind, providerId } = selected.ref
  const next = {
    id: current?.id ?? randomString(), memberId: target.ref.id,
    source: { objectType, memberId, kind, providerId },
    ...(fixedInputs && Object.keys(fixedInputs).length ? { fixedInputs } : {}),
  }
  return current ? rows.map(row => row === current ? next : row) : [...rows, next]
}

export async function loadEditor(props: EditorProps, signal: AbortSignal) {
  const { request, subject, businessTypeId, modelRevision, model } = props
  if (!props.template) {
    const { binding, members, preview } = await readMapping(request, { subject }, businessTypeId, signal, modelRevision)
    return { binding: preview ? { ...binding, modelRevision: preview } : binding, members, choices: [] as MappingMember[], incomplete: false }
  }
  if (!modelRevision) throw new Error('model')
  const bindingPath = path(subject, businessTypeId)
  const [response, providers] = await Promise.all([
    request.get<Binding>(bindingPath, undefined, { signal, hiddenError: true }),
    props.providers ?? objectCapabilitiesApi({ request }).models(subject.type, subject.id, signal),
  ])
  const binding: Binding = response.result ?? {
    objectType: subject.type, objectId: subject.id, businessTypeId, modelRevision, templateOnly: true,
    enabled: true, revision: 0, members: [], productMappings: [],
  }
  if (![200, 204].includes(response.status) || !binding.enabled || binding.detached || binding.members?.length ||
    binding.productBindingId || binding.objectId !== subject.id || binding.objectType !== subject.type ||
    binding.businessTypeId !== businessTypeId || (!binding.templateOnly && !binding.productMappings?.length)) throw new Error('unavailable')
  if (!Number.isSafeInteger(binding.modelRevision) || binding.modelRevision < 1 || binding.modelRevision > modelRevision) throw new Error('revision')
  const applied = binding.modelRevision === modelRevision ? model :
    await readMappingModel(request, bindingPath, binding.modelRevision, signal)
  if (!applied) throw new Error('model')
  return { binding, members: templateTargets(applied, subject.type, businessTypeId), choices: templateChoices(providers),
    incomplete: providers.some(provider => provider.status === 'unavailable') }
}

function usableTemplate(item: Binding, businessTypeId: string) {
  return item.id && item.enabled && !item.detached && item.templateOnly !== false &&
    item.productMappings?.length && item.businessTypeId === businessTypeId
}

export async function loadSource(props: EditorProps, source: ObjectReference, signal: AbortSignal): Promise<SourceCatalog> {
  const [catalog, templates] = await Promise.all([
    readMappingCatalog(props.request, source, signal),
    props.request.get<Binding[]>(path(source, props.businessTypeId) + '/_templates', undefined, { signal, hiddenError: true }),
  ])
  if (templates.status !== 200) throw new Error('unavailable')
  return { source, ...catalog, templates: (templates.result ?? []).filter(item => usableTemplate(item, props.businessTypeId)) }
}

function supportsSource(relation: SourceRelation, type: string, row: TemplateMapping) {
  const kind = mappingMemberKind(row.source.kind)
  return row.source.objectType === type && !!kind && relation.mappingKinds.includes(kind)
}

export function linksFor(source: ObjectReference, preset: Binding, relations: readonly SourceRelation[]) {
  const links: SourceLink[] = []
  for (const relation of relations) {
    if (!preset.id || !preset.productMappings?.some(row => supportsSource(relation, source.type, row))) continue
    links.push({ objectType: source.type, objectId: source.id, relationId: relation.relationId,
      templateBindingId: preset.id, templateRevision: preset.revision })
  }
  return links
}

export const versionKey = (id: string, revision: number) => JSON.stringify([id, revision])
export function inheritedRows(links: SourceLink[], presets: Map<string, Binding>, relations: readonly SourceRelation[]) {
  const rows: Mapping[] = []
  for (const link of links) {
    const relation = relations.find(item => item.relationId === link.relationId)
    if (!relation) continue
    const preset = presets.get(versionKey(link.templateBindingId, link.templateRevision))
    for (const row of preset?.productMappings ?? []) {
      if (!supportsSource(relation, link.objectType, row)) continue
      rows.push({ id: row.id, memberId: row.memberId, relationId: link.relationId, source: { ...row.source, objectId: link.objectId },
        ...(row.fixedInputs && { fixedInputs: row.fixedInputs }) })
    }
  }
  return rows
}

export async function pinnedTemplate(request: MappingRequest, link: SourceLink, signal: AbortSignal, binding: Binding) {
  const url = root + '/' + encodeURIComponent(link.templateBindingId) + '/revisions/' + link.templateRevision
  const result = await request.get<Binding>(url, undefined, { signal, hiddenError: true })
  const item = result.result
  if (result.status !== 200 || !item || !usableTemplate(item, binding.businessTypeId) ||
    item.id !== link.templateBindingId || item.revision !== link.templateRevision ||
    item.modelRevision !== binding.modelRevision) throw new Error('revision')
  return item
}

export async function submitMapping(request: MappingRequest, draft: Binding, template: boolean, original?: Binding) {
  // 仅新选来源不依赖独立关系。沿用旧来源时保留原有的解绑失效语义，包括仅调整预设版本或固定参数。
  const previous = [...(original?.members ?? []), ...(original?.effectiveMembers ?? [])]
  const binding = template ? draft : {
    ...draft,
    sourceLinks: draft.sourceLinks?.map(link => {
      const prior = original?.sourceLinks?.find(item => item.relationId === link.relationId && sourceKey(item) === sourceKey(link))
      return prior ? { ...prior, ...link } : { ...link, mappingOnly: true }
    }),
    members: draft.members.map(row => {
      if (!row.relationId || row.inactive) return row
      const prior = previous.find(item => item.memberId === row.memberId && sameMappingSource(item, row))
      if (!prior) return { ...row, mappingOnly: true }
      return prior.mappingOnly === undefined ? row : { ...row, mappingOnly: prior.mappingOnly }
    }),
  }
  return saveMapping(request, draft.revision, binding, { bindSources: false })
}
