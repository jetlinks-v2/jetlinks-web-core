import { computed, ref, shallowReactive, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { objectUsageKey } from './usages'
import { valueFieldName } from './valueDisplay'
import {
  batchMappingDraft, mappedMember, mappingChoice, mappingKinds, matchesMember, memberKey,
  readMapping, readMappingSources, sameMappingSource, savedMappingCatalogs, saveMapping,
  type MappingEdit, type MappingKind, type MappingMember, type MappingRequest, type MappingSourceReference, type MappingTarget, type MappingType,
} from './modelMapping'

type MappingData = Awaited<ReturnType<typeof readMapping>>
type Catalog = { source: MappingSourceReference; members: MappingMember[] }

function editedChoice(edit: MappingEdit) {
  return edit ? mappingChoice(edit.source, edit.member) : undefined
}

export function useObjectModelMapping(
  props: { target: MappingTarget; types: MappingType[]; request: MappingRequest; readonly?: boolean },
  saved: () => void,
) {
  const { locale, t } = useI18n()
  const type = ref<string>()
  watch(() => props.types, types => {
    if (!types.some(item => item.id === type.value)) type.value = types.length === 1 ? types[0].id : undefined
  }, { immediate: true })

  const data = shallowRef<MappingData>()
  const latest = shallowRef<MappingData>()
  const changes = shallowReactive(new Map<string, MappingEdit>())
  const savedNames = shallowReactive(new Map<string, string>())
  const catalogs = shallowReactive<Partial<Record<MappingKind, Catalog>>>({})
  const existing = shallowReactive<Partial<Record<MappingKind, Catalog>>>({})
  const loading = ref(false)
  const saving = ref(false)
  const failure = ref<'read' | 'saveFailed' | 'source' | 'conflict' | 'changed'>()
  const refresh = ref(0)
  const reviewing = ref(false)
  const expanded = ref(false)
  let signal: AbortSignal

  function read(typeId: string, signal: AbortSignal) {
    const revision = props.readonly ? undefined : props.types.find(item => item.id === typeId)?.revision
    return readMapping(props.request, props.target, typeId, signal, revision)
  }

  watch([type, () => props.target, () => props.request, () => props.readonly, refresh], async (_, __, cleanup) => {
    const controller = new AbortController()
    cleanup(() => controller.abort())
    signal = controller.signal
    data.value = latest.value = failure.value = undefined
    saving.value = loading.value = reviewing.value = expanded.value = false
    changes.clear()
    savedNames.clear()
    for (const kind of mappingKinds) catalogs[kind] = existing[kind] = undefined
    if (!type.value || !props.types.some(item => item.id === type.value)) return
    loading.value = true
    try {
      const result = await read(type.value, signal)
      if (controller.signal.aborted) return
      data.value = result
      const source = props.target.source
      const saved = savedMappingCatalogs(props.request, result.binding, source, result.sources, signal)
      for (const kind of mappingKinds) {
        if (!result.members.some(item => item.ref.kind === kind)) continue
        if (source && (!source.mappingKinds || source.mappingKinds.includes(kind))) {
          catalogs[kind] = existing[kind] = { source, members: result.sources }
        }
        // 展示补充信息不阻塞配置，也不能覆盖用户刚选择的设备。
        void saved(kind).then(catalog => {
          if (controller.signal.aborted || !catalog) return
          if (catalog instanceof Map) {
            for (const [key, name] of catalog) if (name) savedNames.set(key, name)
            return
          }
          existing[kind] = catalog
          catalogs[kind] ??= catalog
        }).catch(() => { /* 不可见的来源只显示已设置。 */ })
      }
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
      const known = [...Object.values(catalogs), ...Object.values(existing)].find(c => c?.source.type === source.type && c.source.id === source.id)
      const catalog = { source, members: known?.members ?? await readMappingSources(props.request, source, scope) }
      if (scope.aborted) return
      catalogs[kind] = catalog
      if (failure.value === 'source') failure.value = undefined
    } catch {
      if (!scope.aborted) failure.value = 'source'
    } finally {
      if (!scope.aborted) loading.value = false
    }
  }

  const name = (item: MappingMember) => valueFieldName(item.metadata, locale.value, item.name)
  function group(kind: MappingKind) {
    const { binding, members } = data.value!
    const catalog = catalogs[kind]
    const rows = members.filter(member => member.ref.kind === kind).map(member => {
      const key = memberKey(member)
      const direct = mappedMember(binding.members, member)
      const active = binding.effectiveMembers ? mappedMember(binding.effectiveMembers, member) : direct?.inactive ? undefined : direct
      const edit = changes.get(key)
      const compatible = catalog?.members.filter(candidate => matchesMember(member, candidate)) ?? []
      const labels = compatible.map(name)
      const names = new Set<string>()
      const duplicates = new Set<string>()
      for (const label of labels) {
        if (names.has(label)) duplicates.add(label)
        names.add(label)
      }
      const options = compatible.map((item, index) => ({
        value: memberKey(item), item, label: labels[index],
        description: !duplicates.has(labels[index]) ? undefined
          : [item.sourceName, item.ref.id].filter(Boolean).join(' · '),
      }))
      const changed = edit !== undefined
      const selection = changed ? editedChoice(edit) : active
      const findOption = (choice: typeof selection) => catalog && choice
        ? options.find(option => sameMappingSource(choice, mappingChoice(catalog.source, option.item)))
        : undefined
      const chosen = findOption(selection)
      const inherited = !direct && !!active && !changed
      const next = latest.value?.binding
      const previous = next && mappedMember(next.members, member)
      const conflict = !!next && changed && !sameMappingSource(direct, previous) && !sameMappingSource(previous, selection)
      const latestName = previous?.inactive ? t('components.ObjectModelMapping.inactive')
        : findOption(previous)?.label ?? t(previous ? 'components.ObjectModelMapping.other' : 'components.ObjectModelMapping.unset')
      const saved = existing[kind]
      const original = active && saved?.members.find(item => sameMappingSource(active, mappingChoice(saved.source, item)))
      const source = active?.source
      const savedName = source && savedNames.get(objectUsageKey({ type: source.objectType, id: source.objectId }))
      const current = edit ? [edit.source.name || edit.source.id, name(edit.member)].join(' · ')
        : edit === null ? t('components.ObjectModelMapping.removing')
          : original ? [saved?.source.name, name(original)].join(' · ')
            : active ? savedName ?? t('components.ObjectModelMapping.connected')
              : direct?.inactive ? t('components.ObjectModelMapping.inactive') : undefined
      const unit = 'valueType' in member.metadata ? member.metadata.valueType?.unit : undefined
      return { member, key, label: name(member), unit, options, conflict, latestName, direct, active, changed, inherited, chosen, current,
        canRestore: !!binding.productBindingId, single: kind !== 'action' && !active && !changed && options.length === 1 }
    })
    return { kind, source: catalog?.source, rows }
  }
  const groups = computed(() => data.value ? mappingKinds.map(group).filter(g => g.rows.length) : [])
  const conflicts = computed(() => groups.value.flatMap(g => g.rows.filter(row => row.conflict)))
  const controls = computed(() => groups.value.find(g => g.kind === 'action')?.rows.filter(row => row.changed) ?? [])

  function choose(member: MappingMember, selected?: MappingMember) {
    const binding = data.value?.binding
    if (props.readonly || !binding || member.ref.kind === 'query' || saving.value || loading.value) return
    const source = catalogs[member.ref.kind]?.source
    if (selected && !source) return
    const edit = selected && source ? { source, member: selected } : null
    const prior = mappedMember(selected ? binding.effectiveMembers ?? binding.members : binding.members, member)
    if (sameMappingSource(prior, editedChoice(edit))) changes.delete(memberKey(member))
    else changes.set(memberKey(member), edit)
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
    } catch {
      if (!scope.aborted) failure.value = 'conflict'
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
      if ((!keep && stale.has(key)) || sameMappingSource(current, editedChoice(edit))) changes.delete(key)
    }
    data.value = latest.value
    latest.value = failure.value = undefined
  }

  async function submit() {
    if (props.readonly || !data.value || saving.value || loading.value || !changes.size || latest.value
      || failure.value === 'conflict' || failure.value === 'changed') return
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
  return { type, data, groups, controls, changes, choose, chooseSource, expanded, reviewing,
    loading, saving, failure, refresh, submit, latest, conflicts, compare, resolveConflict }
}
