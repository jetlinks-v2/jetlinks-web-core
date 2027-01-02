import { computed, ref, shallowRef, shallowReactive, watch } from 'vue'
import { isEqual } from 'lodash-es'
import { useI18n } from 'vue-i18n'
import { objectCapabilitiesApi } from './api'
import { valueFieldName } from './valueDisplay'
import { resolveReferenceNames } from './references'
import { objectUsageKey } from './usages'
import { mappingMemberKind } from './metadata'
import { createEventFieldRows, incompleteEventFields, initialEventFields, selectedEventFields, updateEventFields } from './eventFieldMapping'
import {
  mappingChoice, mappingDraft, memberKey, needsEventFields, sameMapping, sameMappingSource, type Binding, type EventFields, type MappingMember,
  type Mapping, type MappingKind, type MappingSourceReference, type SourceLink, type TemplateMapping,
} from './modelMapping'
import {
  compatible, completeFixedInputs, editTemplate, fixedInputFields, inheritedRows, linksFor, loadEditor, loadSource, pinnedTemplate, sourceKey, sourceOf,
  submitMapping, targetMatch, versionKey, type EditorProps, type SourceCatalog,
} from './sourceMapping'
import type { ObjectReference } from './types'

const sourceName = (source: ObjectReference) => source.name || source.id
const presetKey = (source: string, relation: string) => JSON.stringify([source, relation])
const memberUnit = (item: MappingMember) =>
  item.ref.kind === 'property' && 'valueType' in item.metadata ? item.metadata.valueType?.unit : undefined

/** 名称按当前语言判重。只有同名才把标识带入选中值和控制确认。 */
function duplicates(values: string[]) {
  const seen = new Set<string>()
  const repeated = new Set<string>()
  for (const value of values) {
    if (seen.has(value)) repeated.add(value)
    seen.add(value)
  }
  return repeated
}

export function useSourceMapping(props: EditorProps, onManualSource?: (row: string) => void) {
  const { locale, t } = useI18n()
  const eventFields = computed(() => props.template ? undefined : createEventFieldRows(locale.value))
  const loaded = shallowRef<Awaited<ReturnType<typeof loadEditor>>>()
  const links = shallowRef<SourceLink[]>([])
  const members = shallowRef<Mapping[]>([])
  const rules = shallowRef<TemplateMapping[]>([])
  const catalogs = shallowReactive(new Map<string, SourceCatalog>())
  const versions = shallowReactive(new Map<string, Binding>())
  const hints = shallowReactive(new Map<string, string>())
  const last = shallowRef<{ links: SourceLink[]; members: Mapping[] }>()
  const carried = ref(0)
  const busy = ref(false)
  const canUndo = computed(() => !!last.value && !busy.value)
  const saving = ref(false)
  const error = ref('')
  const refresh = ref(0)
  const focused = ref('')
  const relations = computed(() => props.relations ?? [])
  const name = (item: MappingMember) => valueFieldName(item.metadata, locale.value, item.name)
  const current = computed(() => loaded.value?.binding)
  const dirty = computed(() => !!current.value && (props.template
    ? !isEqual(rules.value, current.value.productMappings ?? [])
    : !isEqual(members.value, current.value.members) || !isEqual(links.value, current.value.sourceLinks ?? [])))
  // 缺少已固定的修订时，无法判断全部覆盖和冲突。只展示已获准读取的来源，整份草稿保持只读。
  const presetBlocked = computed(() => links.value.some(link => !catalogs.has(sourceKey(link)) ||
    !versions.has(versionKey(link.templateBindingId, link.templateRevision))))
  const inherited = computed(() => inheritedRows(links.value.filter(link => catalogs.has(sourceKey(link))), versions, relations.value))
  const duplicateNames = computed(() => duplicates([...catalogs.values()].map(item => sourceName(item.source))))
  function sourceLabel(source: ObjectReference) {
    const label = sourceName(source)
    return duplicateNames.value.has(label) && label !== source.id ? label + ' (' + source.id + ')' : label
  }
  const sources = computed(() => [...catalogs].map(([key, catalog]) => ({
    ...catalog, key, label: sourceLabel(catalog.source),
    defaults: catalog.templates.filter(preset => preset.modelRevision === current.value?.modelRevision),
    links: links.value.filter(link => sourceKey(link) === key),
  })))

  let scope: AbortSignal
  function remember(catalog: SourceCatalog, revision = current.value?.modelRevision) {
    catalogs.set(objectUsageKey(catalog.source), catalog)
    for (const item of catalog.templates) {
      if (item.id && item.modelRevision === revision) versions.set(versionKey(item.id, item.revision), item)
    }
  }

  function checkpoint() {
    last.value = { links: links.value, members: members.value }
    carried.value = 0
    error.value = ''
  }

  function resetDraft() {
    hints.clear()
    last.value = undefined
    carried.value = 0
  }

  function undo() {
    if (!last.value || busy.value) return
    links.value = last.value.links
    members.value = last.value.members
    resetDraft()
    error.value = ''
  }

  // 同一设备的不同用途可以继承不同修订。只替换当前用途，保留其余链接和手动选择。
  function apply(source: ObjectReference, relationId: string, preset?: Binding) {
    if (presetBlocked.value) return
    const allowed = relations.value.filter(item => item.relationId === relationId)
    const replacement = preset && linksFor(source, preset, allowed)[0]
    if (preset && !replacement) return
    const key = objectUsageKey(source)
    const next = [...links.value]
    const index = next.findIndex(link => sourceKey(link) === key && link.relationId === relationId)
    if (replacement) next[index < 0 ? next.length : index] = replacement
    else if (index >= 0) next.splice(index, 1)
    if (isEqual(next, links.value)) return
    checkpoint()
    hints.clear()
    links.value = next
  }

  async function readSource(source: MappingSourceReference, signal: AbortSignal): Promise<SourceCatalog> {
    try {
      return await loadSource(props, source, signal)
    } catch {
      return { source, choices: [], templates: [], incomplete: true }
    }
  }

  async function resolveSource(source: MappingSourceReference) {
    if (!source.id || busy.value || !loaded.value || props.template || presetBlocked.value) return
    const signal = scope
    busy.value = true
    error.value = ''
    try {
      const key = objectUsageKey(source)
      const cached = catalogs.get(key)
      const catalog = cached && !cached.incomplete ? cached : await readSource(source, signal)
      if (signal.aborted) return
      remember(catalog)
      return sources.value.find(row => row.key === key)
    } finally {
      if (!signal.aborted) busy.value = false
    }
  }

  async function add(source: MappingSourceReference, retryOnly = false) {
    const signal = scope
    const item = await resolveSource(source)
    // 重试仅更新目录，不能因刷新失败的旧来源而新增继承关系。
    if (!item || signal.aborted || retryOnly) return
    if (!focused.value) {
      // 从关联设备进入时，沿用所选用途，不能因同一设备还有其他能力而建立额外关系。
      hints.clear()
      const candidates = rows.value.filter(row => !row.selectedKey && !row.conflict && allows(row, source))
      const first = candidates.find(row => matchingPresets(item, row.target).length)
      if (first) choose(first.key, source, item)
      for (const row of rows.value) {
        if (!row.selectedKey && !row.conflict && allows(row, source)) hints.set(row.key, item.key)
      }
    }
    if (focused.value) onManualSource?.(focused.value)
    focused.value = ''
  }

  watch([() => props.subject.type, () => props.subject.id, () => props.businessTypeId, () => props.modelRevision, () => props.template, () => props.providers, refresh],
    async (_, __, cleanup) => {
      const controller = new AbortController()
      const signal = scope = controller.signal
      cleanup(() => controller.abort())
      loaded.value = undefined
      catalogs.clear()
      versions.clear()
      resetDraft()
      links.value = []
      members.value = []
      rules.value = []
      error.value = focused.value = ''
      busy.value = true
      try {
        const result = await loadEditor(props, signal)
        if (signal.aborted) return
        const binding = result.binding
        if (!props.template) {
          const byId = new Map<string, ObjectReference>()
          for (const link of binding.sourceLinks ?? []) byId.set(sourceKey(link), sourceOf(link))
          for (const row of binding.effectiveMembers ?? binding.members) {
            if (row.source.objectId && !row.inactive) byId.set(sourceKey(row.source), sourceOf(row.source))
          }
          const api = objectCapabilitiesApi({ request: props.request })
          const [resolved] = await resolveReferenceNames([{ items: [...byId.values()], limited: false }],
            (type, ids) => api.objects(type, ids, signal))
          const all = await Promise.all(resolved.items.filter(item => !item.unavailable).map(source => readSource(source, signal)))
          if (signal.aborted) return
          for (const catalog of all) remember(catalog, binding.modelRevision)
          const checked = new Set<string>()
          for (const link of binding.sourceLinks ?? []) {
            const key = versionKey(link.templateBindingId, link.templateRevision)
            if (!catalogs.has(sourceKey(link)) || versions.has(key) || checked.has(key)) continue
            checked.add(key)
            try {
              const previous = await pinnedTemplate(props.request, link, signal, binding)
              if (signal.aborted) return
              versions.set(key, previous)
            } catch {
              if (signal.aborted) return
              // 不用当前预设或其他修订替代。缺失的版本会使编辑器进入只读状态。
            }
          }
        }
        links.value = binding.sourceLinks ?? []
        members.value = binding.members
        rules.value = binding.productMappings ?? []
        loaded.value = result
      } catch (e) {
        if (!signal.aborted) error.value = e instanceof Error && e.message === 'revision' ? 'revision' : 'readError'
      } finally {
        if (!signal.aborted) busy.value = false
      }
      if (!signal.aborted && props.selectedSource) await add(props.selectedSource)
    }, { immediate: true })

  watch(() => props.selectedSource, source => { if (source) void add(source) })

  const mappings = computed(() => (loaded.value?.members ?? []).map(target => {
    const key = memberKey(target)
    const kind = target.ref.kind as MappingKind
    const custom = members.value.find(row => targetMatch(row, target))
    const defaults = inherited.value.filter(row => targetMatch(row, target))
    const conflict = !custom && defaults.length > 1
    const fallback = custom && defaults.length === 1 ? defaults[0] : undefined
    const rule = rules.value.find(row => targetMatch(row, target))
    const active = custom ?? (!conflict ? defaults[0] : undefined)
    const selected = props.template ? rule : active
    const choices = props.template
      ? [{ source: props.subject, choices: loaded.value!.choices }]
      : [...catalogs.values()]
    const relation = relations.value.find(item => item.mappingKinds.includes(kind))
    const options = choices.flatMap(({ source, choices }) => {
      if (!props.template && !relation) return []
      const available = choices.filter(entry => compatible(target, entry, eventFields.value))
      const repeatedNames = duplicates(available.map(name))
      const repeatedIds = duplicates(available.map(item => item.ref.id))
      return available.map(entry => {
        const ref = entry.ref
        const title = name(entry)
        const id = repeatedIds.has(ref.id) ? ref.providerId + ' / ' + ref.id : ref.id
        const suffix = repeatedNames.has(title) && id !== title ? ' (' + id + ')' : ''
        const label = (props.template ? '' : sourceLabel(source) + ' / ') + title + suffix
        const detail = entry.metadata.description || (!suffix && available.length > 1 && title !== id ? id : '')
        const project = needsEventFields(target, entry)
        const description = [memberUnit(entry), detail, project && t('components.ObjectModelMapping.mapFields')].filter(Boolean).join(' · ')
        const matches = (item?: Mapping | TemplateMapping) => !!item
          && (props.template || ('objectId' in item.source && item.source.objectId === source.id))
          && item.source.objectType === ref.type && item.source.providerId === ref.providerId
          && item.source.memberId === ref.id && mappingMemberKind(item.source.kind) === kind
        return {
          title: title + suffix, sourceKey: objectUsageKey(source), label, description, entry, source: { ...source, relationId: relation?.relationId },
          value: JSON.stringify([source.type, source.id, memberKey(entry)]),
          project, chosen: !active?.inactive && matches(selected),
          preset: matches(fallback),
        }
      })
    })
    const chosen = options.find(item => item.chosen)
    const preset = options.find(item => item.preset)
    const fixedFields = chosen ? fixedInputFields(target, chosen.entry) : []
    const missingInputs = fixedFields.length > 0 && !completeFixedInputs(fixedFields, selected?.fixedInputs)
    const fieldRows = chosen && eventFields.value && (chosen.project || Object.keys(active?.fields ?? {}).length)
      ? selectedEventFields(eventFields.value(target, chosen.entry), active?.fields ?? {}) : []
    const changed = !presetBlocked.value && !props.template && (kind === 'action' || fieldRows.length > 0) && !sameMapping(
      (current.value?.effectiveMembers ?? current.value?.members)?.find(item => !item.inactive && targetMatch(item, target)),
      active?.inactive ? undefined : active,
    )
    const changedControl = changed && kind === 'action'
    const missingFields = changed && fieldRows.length > 0 && incompleteEventFields(fieldRows)
    return {
      key, target, kind, label: name(target), unit: memberUnit(target), options, chosen, changedControl, conflict, inactive: !!active?.inactive,
      fixedFields, missingInputs, fixedInputs: selected?.fixedInputs, fieldRows, missingFields,
      missing: !chosen && !active?.inactive && (!!selected || (presetBlocked.value &&
        !!current.value?.effectiveMembers?.some(item => !item.inactive && targetMatch(item, target)))),
      inherited: !custom && defaults.length === 1,
      selectedKey: active && sourceKey(active.source),
      presetKeys: defaults.map(row => presetKey(sourceKey(row.source), row.relationId!)),
      remove: !!(props.template ? rule : custom), restore: !!fallback,
      restoreLabel: preset?.label, restoreUnit: preset && memberUnit(preset.entry),
    }
  }))

  // 空行只提示上方最近一次选中的兼容设备。提示不参与脏检查，也不写入映射。
  const rows = computed(() => {
    let previous: string | undefined
    return mappings.value.map(row => {
      const explicit = hints.get(row.key)
      const key = explicit ?? (!row.selectedKey && !row.conflict ? previous : undefined)
      const linked = props.selectedSource
      const device = key && (!linked || key !== objectUsageKey(linked) || allows(row, linked)) &&
        row.options.find(option => option.sourceKey === key)?.source
      const hint = key && device ? { key, label: sourceLabel(device) } : undefined
      if (explicit || row.selectedKey || row.conflict) previous = explicit ?? row.chosen?.sourceKey
      return { ...row, hint }
    })
  })

  const pinned = computed(() => sources.value.flatMap(item => item.links.map(link => {
    const relationId = link.relationId
    const key = presetKey(item.key, relationId)
    const affected = rows.value.filter(row => row.presetKeys.includes(key))
    const update = item.defaults.find(preset => preset.id === link.templateBindingId && preset.revision > link.templateRevision
      && linksFor(item.source, preset, relations.value).some(next => next.relationId === relationId))
    return { ...item, presetKey: key, relationId, pinned: link, update, orphan: !affected.length,
      retained: affected.filter(row => row.remove && !row.inactive).length }
  })))
  const orphanSources = computed(() => presetBlocked.value ? [] : pinned.value.filter(item => item.orphan))

  function matchingPresets(item: typeof sources.value[number], target: MappingMember) {
    return item.defaults.filter(preset => preset.productMappings?.some(rule =>
      rule.source.objectType === item.source.type && targetMatch(rule, target)))
  }

  function presetsFor(row: typeof rows.value[number], selectedKey: string) {
    if (presetBlocked.value || (row.selectedKey && row.selectedKey !== selectedKey)) return []
    const active = pinned.value.filter(item => row.presetKeys.includes(item.presetKey))
    const item = sources.value.find(source => source.key === selectedKey)
    if (!item || item.incomplete) return active
    const relationId = row.options.find(option => option.sourceKey === item.key)?.source.relationId
    if (!relationId || item.links.some(link => link.relationId === relationId)) return active
    const defaults = matchingPresets(item, row.target)
    return defaults.length ? [...active, { ...item, defaults, presetKey: presetKey(item.key, relationId),
      relationId, pinned: undefined, update: undefined, retained: 0 }] : active
  }

  function allows(row: typeof mappings.value[number], source: MappingSourceReference) {
    return (!source.mappingKinds || source.mappingKinds.includes(row.kind)) &&
      row.options.find(option => option.sourceKey === objectUsageKey(source) &&
        (!source.relationId || source.relationId === option.source.relationId))?.source.relationId
  }

  async function pick(rowKey: string, source: MappingSourceReference) {
    const signal = scope
    const item = await resolveSource(source)
    if (!item || signal.aborted) return 'aborted'
    return choose(rowKey, source, item)
  }

  function choose(rowKey: string, source: MappingSourceReference, item: typeof sources.value[number]) {
    const row = rows.value.find(row => row.key === rowKey)
    if (!row) return 'aborted'
    const relation = allows(row, source)
    if (!relation) return item.incomplete ? 'unavailable' : 'empty'
    if (row.selectedKey || row.conflict) return 'choose'
    hints.set(rowKey, item.key)
    const defaults = matchingPresets(item, row.target)
    if (item.incomplete || item.links.some(link => link.relationId === relation) || defaults.length !== 1) return 'choose'

    // 各用途独立校验、整份继承。已有配置、来源受限或不完整的用途留给用户选择。
    const targets = new Set<string>()
    const additions = linksFor(source, defaults[0], relations.value).filter(link => {
      if ((source.relationId && source.relationId !== link.relationId) ||
        item.links.some(current => current.relationId === link.relationId)) return false
      const proposed = inheritedRows([link], versions, relations.value)
      const keys = new Set<string>()
      for (const mapping of proposed) {
        const target = rows.value.find(entry => targetMatch(mapping, entry.target))
        if (!target || target.selectedKey || target.conflict || keys.has(target.key) ||
          matchingPresets(item, target.target).length !== 1 || allows(target, source) !== link.relationId ||
          !target.options.some(entry => !entry.project && entry.sourceKey === item.key &&
            sameMappingSource(mappingChoice(entry.source, entry.entry), mapping) &&
            completeFixedInputs(fixedInputFields(target.target, entry.entry), mapping.fixedInputs))) return false
        keys.add(target.key)
      }
      keys.forEach(key => targets.add(key))
      return keys.size > 0
    })
    if (!targets.has(rowKey)) return 'choose'
    checkpoint()
    hints.clear()
    links.value = [...links.value, ...additions]
    carried.value = targets.size
    return 'applied'
  }

  const groups = computed(() => {
    const primary: typeof rows.value = [], other: typeof rows.value = []
    for (const row of rows.value) {
      if (!props.template || row.options.length || row.remove) primary.push(row)
      else other.push(row)
    }
    return { primary, other }
  })
  const templateEmpty = computed(() => {
    if (!props.template || !loaded.value || groups.value.primary.length || loaded.value.incomplete) return
    return loaded.value.choices.length ? 'noCompatible' : 'noSources'
  })

  function change(row: typeof rows.value[number], value?: unknown, fixedInputs?: Record<string, unknown>, fields?: EventFields) {
    if (presetBlocked.value) return
    const option = row.options.find(item => item.value === value)
    if (value && !option) return
    if (option && !completeFixedInputs(fixedInputFields(row.target, option.entry), fixedInputs)) return
    if (option?.chosen && row.kind === 'action' && isEqual(row.fixedInputs ?? {}, fixedInputs ?? {})) return
    if (option?.chosen && row.kind === 'event' && (!fields || isEqual(fields, members.value.find(item => targetMatch(item, row.target))?.fields))) return
    error.value = ''
    if (props.template) {
      rules.value = editTemplate(rules.value, row.target, option?.entry, fixedInputs)
    } else if (current.value) {
      const binding = { ...current.value, members: members.value }
      if (option?.project && eventFields.value && !fields) fields = initialEventFields(eventFields.value(row.target, option.entry))
      const draft = mappingDraft(binding, row.target, option?.source, option?.entry, fields, fixedInputs)
      const defaults = inherited.value.filter(item => targetMatch(item, row.target))
      // 选回唯一的预设来源时删除覆盖。同项多来源需要保留显式选择。
      const next = defaults.length === 1 && option && sameMapping(
        draft.members.find(item => targetMatch(item, row.target)), defaults[0],
      ) ? draft.members.filter(item => !targetMatch(item, row.target)) : draft.members
      hints.delete(row.key)
      if (isEqual(next, members.value)) return
      checkpoint()
      members.value = next
    }
  }

  function chooseField(row: typeof rows.value[number], id: string, value?: unknown) {
    if (!row.chosen || !row.fieldRows.length || busy.value) return
    change(row, row.chosen.value, undefined, updateEventFields(row.fieldRows, id, value))
  }

  const emptyTemplate = computed(() => !!props.template && !rules.value.length)
  const canSave = computed(() => dirty.value && !busy.value && !presetBlocked.value && !emptyTemplate.value &&
    !rows.value.some(row => row.conflict || row.missingInputs || row.missingFields))
  async function submit() {
    if (!canSave.value || !current.value) return
    const signal = scope
    const { objectType, objectId, businessTypeId, modelRevision, revision, productBindingId, productRevision } = current.value
    const draft: Binding = {
      objectType, objectId, businessTypeId, modelRevision, revision, enabled: true,
      members: members.value, productBindingId, productRevision,
      ...(props.template ? { templateOnly: current.value.templateOnly, productMappings: rules.value } : { sourceLinks: links.value }),
    }
    busy.value = saving.value = true
    error.value = ''
    try {
      const saved = await submitMapping(props.request, draft, !!props.template, current.value)
      if (!signal.aborted) {
        members.value = saved.members
        links.value = saved.sourceLinks ?? []
        rules.value = saved.productMappings ?? []
        loaded.value = { ...loaded.value!, binding: saved }
        resetDraft()
        return saved
      }
    } catch (e) {
      const failure = e as { status?: number; response?: { status?: number } }
      if (!signal.aborted) error.value = (failure.response?.status ?? failure.status) === 409 ? 'stale' : 'saveError'
    } finally {
      saving.value = false
      if (!signal.aborted) busy.value = false
    }
  }
  return { loaded, busy, saving, emptyTemplate, error, refresh, dirty, rows, groups, templateEmpty, canSave,
    sources, orphanSources, presetBlocked, presetsFor, focused, add, pick, apply, change, chooseField, submit, undo, canUndo, carried }
}
