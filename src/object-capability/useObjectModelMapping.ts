import { computed, ref, shallowReactive, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { valueFieldName } from './valueDisplay'
import type { ObjectMember } from './types'
import {
  batchMappingDraft, mappedMember, matchesMember, memberKey, readMapping, readMappingSources, sameMappingSource, savedMappingCatalog, saveMapping,
  type MappingEdit, type MappingRequest, type MappingSourceReference, type MappingTarget, type MappingType,
} from './modelMapping'

type MappingData = Awaited<ReturnType<typeof readMapping>>
type Group = 'property' | 'action'
type Source = MappingData['binding']['members'][number]['source']

function sameChoice(a?: Source, b?: Source) {
  return a?.objectId === b?.objectId && a?.objectType === b?.objectType && a?.kind === b?.kind
    && a?.memberId === b?.memberId && a?.providerId === b?.providerId
}

type Catalog = { source: MappingSourceReference; members: ObjectMember[] }

export function useObjectModelMapping(props: { target: MappingTarget; types: MappingType[]; request: MappingRequest; readonly?: boolean }, saved: () => void) {
  const { locale, t } = useI18n()
  const type = ref<string>()
  watch(() => props.types, types => {
    if (!types.some(item => item.id === type.value)) type.value = types.length === 1 ? types[0].id : undefined
  }, { immediate: true })

  const data = shallowRef<MappingData>()
  const latest = shallowRef<MappingData>()
  const changes = shallowReactive(new Map<string, MappingEdit>())
  const savedNames = shallowReactive(new Map<Source, string>())
  const catalogs = shallowReactive<Partial<Record<Group, Catalog>>>({})
  const existing = shallowReactive<Partial<Record<Group, Catalog>>>({})
  const loading = ref(false)
  const saving = ref(false)
  const failure = ref<'read' | 'saveFailed' | 'source' | 'conflict' | 'changed'>()
  const refresh = ref(0)
  const reviewing = ref(false)
  const expanded = ref(false)
  let signal: AbortSignal

  watch([type, () => props.target, () => props.request, () => props.readonly, refresh], async (_, __, cleanup) => {
    const controller = new AbortController()
    cleanup(() => controller.abort())
    signal = controller.signal
    data.value = latest.value = failure.value = undefined
    saving.value = loading.value = reviewing.value = expanded.value = false
    changes.clear()
    savedNames.clear()
    catalogs.property = catalogs.action = existing.property = existing.action = undefined
    if (!type.value || !props.types.some(item => item.id === type.value)) return
    loading.value = true
    try {
      const result = await readMapping(props.request, props.target, type.value, signal)
      if (controller.signal.aborted) return
      data.value = result
      const source = props.target.source
      for (const kind of ['property', 'action'] as const) {
        if (source && (!source.mappingKinds || source.mappingKinds.includes(kind))) {
          catalogs[kind] = existing[kind] = { source, members: result.sources }
        }
        // 展示补充信息不阻塞配置，也不能覆盖用户刚选择的设备。
        void savedMappingCatalog(props.request, result.binding, kind, catalogs[kind]?.source, signal).then(catalog => {
          if (controller.signal.aborted || !catalog) return
          if (catalog instanceof Map) {
            for (const [source, name] of catalog) if (name) savedNames.set(source, name)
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
  async function chooseSource(kind: Group, source: MappingSourceReference) {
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

  const name = (item: ObjectMember) => valueFieldName(item.metadata, locale.value, item.name)
  function group(kind: Group) {
    const { binding, members } = data.value!
    const catalog = catalogs[kind]
    const rows = members.filter(member => member.ref.kind === kind).map(member => {
      const key = memberKey(member)
      const direct = mappedMember(binding.members, member)
      const active = mappedMember(binding.effectiveMembers ?? binding.members, member)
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
      const chosen = edit === null ? undefined : options.find(option =>
        edit ? edit.source.id === catalog?.source.id && edit.source.type === catalog.source.type && memberKey(edit.member) === option.value
          : sameMappingSource(active, { source: catalog!.source, member: option.item }))
      const changed = edit !== undefined
      const inherited = !direct && !!active && !changed
      const next = latest.value?.binding
      const previous = next && mappedMember(next.members, member)
      const conflict = !!next && (direct?.relationId !== previous?.relationId || !!direct?.inactive !== !!previous?.inactive
        || !sameChoice(direct?.source, previous?.source)) && !sameMappingSource(previous, edit ?? null)
      const other = previous && options.find(o => sameMappingSource(previous, { source: catalog!.source, member: o.item }))
      const latestName = other?.label ?? (previous ? t('components.ObjectModelMapping.other') : t('components.ObjectModelMapping.removing'))
      const saved = existing[kind]
      const original = active && saved?.members.find(item => sameMappingSource(active, { source: saved.source, member: item }))
      const current = edit ? [edit.source.name || edit.source.id, name(edit.member)].join(' · ')
        : edit === null ? t('components.ObjectModelMapping.removing')
          : original ? [saved?.source.name, name(original)].join(' · ')
            : active ? savedNames.get(active.source) ?? t('components.ObjectModelMapping.connected')
              : direct?.inactive ? t('components.ObjectModelMapping.inactive') : undefined
      const unit = 'valueType' in member.metadata ? member.metadata.valueType?.unit : undefined
      return { member, key, label: name(member), unit, options, conflict, latestName, direct, active, changed, inherited, chosen, current,
        canRestore: !!binding.productBindingId, single: kind === 'property' && !active && !changed && options.length === 1 }
    })
    return { kind, source: catalog?.source, rows }
  }
  const groups = computed(() => data.value ? [group('property'), group('action')].filter(g => g.rows.length) : [])
  const conflicts = computed(() => groups.value.flatMap(g => g.rows.filter(row => row.changed && row.conflict)))
  const controls = computed(() => groups.value.find(g => g.kind === 'action')?.rows.filter(row => row.changed) ?? [])

  function choose(member: ObjectMember, selected?: ObjectMember) {
    const binding = data.value?.binding
    if (props.readonly || !binding || member.ref.kind === 'query' || saving.value || loading.value) return
    const source = catalogs[member.ref.kind]?.source
    if (selected && !source) return
    const edit = selected && source ? { source, member: selected } : null
    const prior = mappedMember(selected ? binding.effectiveMembers ?? binding.members : binding.members, member)
    if (sameMappingSource(prior, edit)) changes.delete(memberKey(member))
    else changes.set(memberKey(member), edit)
  }

  // 发生并发更新时重新拉取并保留草稿。新修订只在用户主动核对后用于下一次提交。
  async function compare() {
    if (!data.value || !type.value || loading.value) return
    const scope = signal
    loading.value = true
    try {
      const next = await readMapping(props.request, props.target, type.value, scope)
      if (scope.aborted) return
      const old = data.value.binding
      if (old.modelRevision !== next.binding.modelRevision || old.productRevision !== next.binding.productRevision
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
      if ((!keep && stale.has(key)) || sameMappingSource(current, edit)) changes.delete(key)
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
