import { computed, ref, shallowReactive, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { mappingMemberKind } from './metadata'
import { objectUsageKey } from './usages'
import { valueFieldName } from './valueDisplay'
import { createEventFieldRows, initialEventFields } from './eventFieldMapping'
import {
  batchMappingDraft, eventProperties, fieldRequirement, mappedMember, mappingChoice, mappingKinds, matchesMember, memberKey,
  needsEventFields, readMapping, readMappingSources, sameMapping, sameMappingSource, savedMappingCatalogs, saveMapping,
  type EventFields, type MappingEdit, type MappingKind, type MappingMember, type MappingRequest, type MappingSourceReference, type MappingTarget, type MappingType,
} from './modelMapping'

type MappingData = Awaited<ReturnType<typeof readMapping>>
type Catalog = { source: MappingSourceReference; members: MappingMember[] }

function editedChoice(edit: MappingEdit) {
  return edit ? mappingChoice(edit.source, edit.member, edit.fields) : undefined
}

export function useObjectModelMapping(
  props: { target: MappingTarget; types: MappingType[]; request: MappingRequest; readonly?: boolean; busy?: boolean },
  saved: () => void,
) {
  const { locale, t } = useI18n()
  const type = ref<string>()
  watch(() => props.types, types => {
    if (!types.some(item => item.id === type.value)) type.value = types.length === 1 ? types[0].id : undefined
  }, { immediate: true })

  const data = shallowRef<MappingData>()
  const latest = shallowRef<MappingData>()
  const changes = shallowReactive(new Map<string, (MappingEdit & { detail?: string }) | null>())
  const savedNames = shallowReactive(new Map<string, string>())
  const catalogs = shallowReactive<Partial<Record<MappingKind, Catalog>>>({})
  const existing = shallowReactive<Partial<Record<MappingKind, Catalog>>>({})
  const loading = ref(false)
  const saving = ref(false)
  const failure = ref<'read' | 'saveFailed' | 'source' | 'conflict' | 'compareFailed' | 'changed'>()
  const needsComparison = computed(() => failure.value === 'conflict' || failure.value === 'compareFailed')
  const refresh = ref(0)
  const reviewing = ref(false)
  const expanded = ref(false)
  let signal: AbortSignal

  function read(typeId: string, signal: AbortSignal) {
    const revision = props.readonly ? undefined : props.types.find(item => item.id === typeId)?.revision
    return readMapping(props.request, props.target, typeId, signal, revision)
  }

  // 回显不阻塞编辑。切换修订后，旧请求不能覆盖新的来源。
  function showSources(result: MappingData, scope: AbortSignal) {
    const { source, subject } = props.target
    const saved = savedMappingCatalogs(props.request, result.binding, source, result.sources, scope)
    savedNames.clear()
    for (const kind of mappingKinds) {
      if (!result.members.some(item => item.ref.kind === kind)) continue
      if (catalogs[kind] === existing[kind]) delete catalogs[kind]
      delete existing[kind]
      const initial = source && (!source.mappingKinds || source.mappingKinds.includes(kind))
        ? { source, members: result.sources } : undefined
      catalogs[kind] ??= initial
      void saved(kind).then(catalog => {
        if (scope.aborted || !catalog || (latest.value ?? data.value) !== result) return
        if (catalog instanceof Map) {
          for (const [key, name] of catalog) if (name) savedNames.set(key, name)
          return
        }
        existing[kind] = catalog
        // 对象自身只是默认候选。已保存的来源可替换默认值，但不能覆盖用户刚改选的来源或草稿。
        if (!catalogs[kind] || (catalogs[kind] === initial && source && !source.relationId
          && source.type === subject.type && source.id === subject.id
          && !result.members.some(item => item.ref.kind === kind && changes.has(memberKey(item))))) {
          catalogs[kind] = catalog
        }
      }).catch(() => { /* 不可见的来源只显示已设置。 */ })
    }
  }

  watch([type, () => props.target, () => props.request, () => props.readonly, refresh], async (_, __, cleanup) => {
    const controller = new AbortController()
    cleanup(() => controller.abort())
    signal = controller.signal
    data.value = latest.value = failure.value = undefined
    saving.value = loading.value = reviewing.value = expanded.value = false
    changes.clear()
    for (const kind of mappingKinds) catalogs[kind] = existing[kind] = undefined
    if (!type.value || !props.types.some(item => item.id === type.value)) return
    loading.value = true
    try {
      const result = await read(type.value, signal)
      if (controller.signal.aborted) return
      data.value = result
      showSources(result, controller.signal)
    } catch {
      if (!controller.signal.aborted) failure.value = 'read'
    } finally {
      if (!controller.signal.aborted) loading.value = false
    }
  }, { immediate: true })

  // 选择某一组的来源只改变候选，保留已配置的数据和其他设备上的草稿。
  async function chooseSource(kind: MappingKind, source: MappingSourceReference) {
    if (source.mappingKinds && !source.mappingKinds.includes(kind)) return
    if (props.readonly || !data.value || saving.value || loading.value) return
    const scope = signal
    loading.value = true
    try {
      const initial = props.target.source
      const known = initial?.type === source.type && initial.id === source.id ? data.value.sources
        : [...Object.values(catalogs), ...Object.values(existing)].find(c => c?.source.type === source.type && c.source.id === source.id)?.members
      const catalog = { source, members: known ?? await readMappingSources(props.request, source, scope) }
      if (scope.aborted) return
      // 仅在关系明确支持时共用监测候选，保留独立的来源、草稿和已有映射。
      if (kind !== 'action') {
        const sibling = kind === 'property' ? 'event' : 'property'
        const other = groups.value.find(group => group.kind === sibling)
        if (source.mappingKinds?.includes(sibling) && other
          && (!other.source || other.source === props.target.source)
          && other.rows.every(row => !row.active && !row.direct && !row.changed)) {
          catalogs[sibling] = catalog
        }
      }
      catalogs[kind] = catalog
      if (failure.value === 'source') failure.value = undefined
    } catch {
      if (!scope.aborted) failure.value = 'source'
    } finally {
      if (!scope.aborted) loading.value = false
    }
  }

  const name = (item: MappingMember) => valueFieldName(item.metadata, locale.value, item.name)
  function labelsFor(items: MappingMember[]) {
    const labels = items.map(name)
    const counts = new Map<string, number>()
    for (const label of labels) counts.set(label, (counts.get(label) ?? 0) + 1)
    return items.map((item, i) => {
      const name = labels[i]
      if (counts.get(name) === 1) return { item, name, label: name }
      const detail = [item.ref.providerId, item.ref.id].join(' · ')
      return { item, name, label: [name, detail].join(' · '), detail }
    })
  }

  function sourceLabels(catalog: Catalog | undefined, kind: MappingKind) {
    if (!catalog) return []
    return labelsFor(catalog.members.filter(item => item.ref.kind === kind)).map(label => ({
      ...label, value: memberKey(label.item), choice: mappingChoice(catalog.source, label.item),
    }))
  }

  // 候选只依赖目录、模型和语言。字段编辑复用同一份选项，不重新遍历来源模型。
  function choices(kind: MappingKind) {
    const candidates = sourceLabels(catalogs[kind], kind)
    const savedItems = existing[kind] === catalogs[kind] ? candidates : sourceLabels(existing[kind], kind)
    const targets = data.value!.members.filter(member => member.ref.kind === kind)
    const eventFieldRows = createEventFieldRows(locale.value)
    const rows = labelsFor(targets).map(({ item: member, label }) => {
      const options = candidates.flatMap(candidate => {
        const { item, detail } = candidate
        if (!matchesMember(member, item)) return []
        const fields = needsEventFields(member, item) ? eventFieldRows(member, item) : undefined
        if (fields && (!fields.some(row => row.options.length) || fields.some(row => row.required && !row.options.length))) return []
        return [{
          ...candidate, fields,
          description: [detail, fields && t('components.ObjectModelMapping.mapFields'),
            kind === 'event' && item.ref.id !== member.ref.id && t('components.ObjectModelMapping.checkEvent')].filter(Boolean).join(' · '),
        }]
      })
      return { member, key: memberKey(member), label, options }
    })
    return { kind, rows, savedItems, eventFieldRows }
  }
  const available = computed(() => data.value ? mappingKinds.map(choices) : [])

  function group({ kind, rows: targets, savedItems, eventFieldRows }: ReturnType<typeof choices>) {
    const { binding } = data.value!
    const catalog = catalogs[kind]
    const saved = existing[kind]
    const rows = targets.map(({ member, key, label, options }) => {
      const direct = mappedMember(binding.members, member)
      const active = binding.effectiveMembers ? mappedMember(binding.effectiveMembers, member) : direct?.inactive ? undefined : direct
      const edit = changes.get(key)
      const changed = edit !== undefined
      const selection = changed ? editedChoice(edit) : active
      const findOption = (choice: typeof selection) => choice && options.find(option => sameMappingSource(choice, option.choice))
      const chosen = findOption(selection)
      const inherited = !direct && !!active && !changed
      const next = latest.value?.binding
      const previous = next && mappedMember(next.members, member)
      const conflict = !!next && changed && !sameMapping(direct, previous) && !sameMapping(previous, selection)
      const fields = edit?.fields ?? (selection?.fields && Object.keys(selection.fields).length ? selection.fields : undefined)
      const fieldRows = chosen && fields
        ? (chosen.fields ?? eventFieldRows(member, chosen.item)).map(row => {
          const value = JSON.stringify(fields[row.id])
          const selected = row.options.find(option => option.value === value)
          return { ...row, value, selected: selected?.label, path: selected?.path }
        }) : []
      const incomplete = !!edit?.fields && (!Object.keys(edit.fields).length || eventProperties(member)
        .some(field => fieldRequirement(field).required && !edit.fields?.[field.id]))

      function fieldSummary(item: MappingMember, values?: EventFields) {
        if (!conflict || !values) return
        return eventFieldRows(member, item).flatMap(field => {
          const value = JSON.stringify(values[field.id])
          const selected = field.options.find(option => option.value === value)
          return selected ? [field.label + ' ← ' + selected.label] : []
        }).join(' · ')
      }

      function describe(mapping: ReturnType<typeof mappedMember>, fallback: 'connected' | 'other') {
        if (!mapping) return
        if (mapping.inactive) return t('components.ObjectModelMapping.inactive')
        const match = saved && savedItems.find(option => sameMappingSource(mapping, option.choice))
        if (match) return [saved.source.name, match.label, fieldSummary(match.item, mapping.fields)].filter(Boolean).join(' · ')
        const source = mapping.source
        const sourceName = savedNames.get(objectUsageKey({ type: source.objectType, id: source.objectId }))
        const option = findOption(mapping)
        if (option) return [sourceName, option.label, fieldSummary(option.item, mapping.fields)].filter(Boolean).join(' · ')
        if (!sourceName) return t('components.ObjectModelMapping.' + fallback)
        // 混合来源不逐个加载模型。仅在同一成员由多个提供方声明时补充提供方标识。
        const otherProvider = (ref: typeof source) => ref.providerId !== source.providerId
          && ref.objectType === source.objectType && ref.objectId === source.objectId
          && ref.memberId === source.memberId && mappingMemberKind(ref.kind) === kind
        const applied = next ?? binding
        const ambiguous = (selection && otherProvider(selection.source))
          || (applied.effectiveMembers ?? applied.members).some(row => !row.inactive && otherProvider(row.source))
        return [sourceName, ambiguous && source.providerId, source.memberId].filter(Boolean).join(' · ')
      }
      const latestName = describe(previous, 'other') ?? t('components.ObjectModelMapping.unset')
      const current = edit ? [edit.source.name || edit.source.id, name(edit.member), edit.detail,
        fieldSummary(edit.member, edit.fields)].filter(Boolean).join(' · ')
        : edit === null ? t('components.ObjectModelMapping.removing')
          : describe(active ?? (direct?.inactive ? direct : undefined), 'connected')
      const unit = 'valueType' in member.metadata ? member.metadata.valueType?.unit : undefined
      const single = kind !== 'action' && !direct && !active && !changed && options.length === 1
        && options[0].item.ref.id === member.ref.id && !options[0].fields
      return { member, key, label, unit, options, fieldRows, incomplete, conflict, latestName, direct, active, changed, inherited, chosen, current,
        canRestore: !!binding.productBindingId, single, otherSource: !!selection && !chosen }
    })
    return { kind, source: catalog?.source, rows }
  }
  const groups = computed(() => available.value.map(group).filter(g => g.rows.length))
  const incomplete = computed(() => groups.value.some(group => group.rows.some(row => row.incomplete)))
  const conflicts = computed(() => groups.value.flatMap(g => g.rows.filter(row => row.conflict)))
  const controls = computed(() => groups.value.find(g => g.kind === 'action')?.rows.filter(row => row.changed) ?? [])

  function choose(member: MappingMember, selected?: MappingMember, fields?: EventFields) {
    const binding = data.value?.binding
    if (props.readonly || !binding || member.ref.kind === 'query' || saving.value || loading.value) return
    const catalog = catalogs[member.ref.kind]
    const option = selected && available.value.find(group => group.kind === member.ref.kind)?.rows
      .find(row => row.member === member)?.options.find(item => item.item === selected)
    if (selected && (!catalog || !option)) return
    const edit = option && catalog ? {
      source: catalog.source,
      member: option.item,
      fields: fields ?? (option.fields && initialEventFields(option.fields)),
      detail: option.detail,
    } : null
    const prior = mappedMember(selected ? binding.effectiveMembers ?? binding.members : binding.members, member)
    if (sameMapping(prior, editedChoice(edit))) changes.delete(memberKey(member))
    else changes.set(memberKey(member), edit)
  }

  function chooseField(row: ReturnType<typeof group>['rows'][number], id: string, value?: unknown) {
    if (!row.chosen) return
    // 只有编辑本事件时才移除来源模型中已失效的路径，其他映射仍原样保存。
    const fields = Object.fromEntries(row.fieldRows.flatMap(field => {
      const path = field.id === id ? field.options.find(option => option.value === value)?.path : field.path
      return path ? [[field.id, path]] : []
    }))
    choose(row.member, row.chosen.item, fields)
  }

  // 发生并发更新时重新拉取并保留草稿。新修订只在用户主动核对后用于下一次提交。
  async function compare() {
    if (!data.value || !type.value || loading.value) return
    const scope = signal
    loading.value = true
    try {
      const next = await read(type.value, scope)
      if (scope.aborted) return
      const old = data.value.binding
      if (data.value.preview !== next.preview || old.modelRevision !== next.binding.modelRevision
        || old.productRevision !== next.binding.productRevision
        || old.productBindingId !== next.binding.productBindingId) {
        failure.value = 'changed'
        return
      }
      latest.value = next
      showSources(next, scope)
    } catch {
      if (!scope.aborted) failure.value = 'compareFailed'
    } finally {
      if (!scope.aborted) loading.value = false
    }
  }
  function resolveConflict(keep: boolean) {
    if (!latest.value) return
    const { binding, members } = latest.value
    const stale = new Set(conflicts.value.map(row => row.key))
    for (const member of members) {
      const key = memberKey(member)
      const edit = changes.get(key)
      if (edit === undefined) continue
      const current = mappedMember(binding.members, member)
      if ((!keep && stale.has(key)) || sameMapping(current, editedChoice(edit))) changes.delete(key)
    }
    data.value = latest.value
    latest.value = failure.value = undefined
  }

  async function submit() {
    if (props.readonly || props.busy || !data.value || saving.value || loading.value || !changes.size || incomplete.value || latest.value
      || needsComparison.value || failure.value === 'changed') return
    if (controls.value.length && !reviewing.value) {
      reviewing.value = true
      return
    }
    const { binding, members } = data.value
    const draft = batchMappingDraft(binding, members, changes)
    if (!draft) return
    if (data.value.preview) draft.modelRevision = data.value.preview
    const scope = signal
    saving.value = true
    try {
      await saveMapping(props.request, binding.revision, draft)
      if (!scope.aborted) saved()
    } catch (cause) {
      if (scope.aborted) return
      const err = cause as { status?: number; response?: { status?: number } }
      failure.value = (err?.response?.status ?? err?.status) === 409 ? 'conflict' : 'saveFailed'
      reviewing.value = false
    } finally {
      if (!scope.aborted) saving.value = false
    }
  }
  return { type, data, groups, controls, changes, choose, chooseField, incomplete, chooseSource, expanded, reviewing,
    loading, saving, failure, needsComparison, refresh, submit, latest, conflicts, compare, resolveConflict }
}
