import { computed, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { i18nText } from '../components/I18n/text'
import type { I18nMessages } from '../components/I18n/types'
import type { ObjectMember } from './types'
import { mappedMember, mappingDraft, matchesMember, memberKey, readMapping, saveMapping, type MappingTarget, type MappingType, type MappingRequest } from './modelMapping'

/** 只编辑当前类型的一个成员。切换来源、类型或关闭对话框会取消旧读取，写入按原修订校验。 */
export function useObjectModelMapping(props: { target: MappingTarget; types: MappingType[]; request: MappingRequest }, saved: () => void) {
  const { locale, t } = useI18n()
  const type = ref<string>()
  watch(() => props.types, types => {
    if (!types.some(item => item.id === type.value)) type.value = types.length === 1 ? types[0].id : undefined
  }, { immediate: true })
  const data = shallowRef<Awaited<ReturnType<typeof readMapping>>>()
  const loading = ref(false)
  const saving = ref(false)
  const error = ref(false)
  const refresh = ref(0)
  const memberId = ref<string>()
  const sourceId = ref<string>()
  const member = computed(() => data.value?.members.find(item => memberKey(item) === memberId.value))
  const compatible = computed(() => {
    const selected = member.value
    return selected ? data.value?.sources.filter(item => matchesMember(selected, item)) ?? [] : []
  })
  const source = computed(() => compatible.value.find(item => memberKey(item) === sourceId.value))
  const direct = computed(() => member.value && mappedMember(data.value?.binding.members, member.value))
  const active = computed(() => member.value && mappedMember(data.value?.binding.effectiveMembers ?? data.value?.binding.members, member.value))
  function option(item: ObjectMember, prefix?: string) {
    const messages = item.metadata.expands?.i18nMessages as I18nMessages | undefined
    const name = i18nText(item.name, messages?.name, locale.value)
    const unit = 'valueType' in item.metadata ? item.metadata.valueType?.unit : undefined
    return { value: memberKey(item), label: [prefix, name, unit, item.ref.id].filter(Boolean).join(' · ') }
  }
  const members = computed(() => data.value?.members.map(item =>
    option(item, t(item.ref.kind === 'property' ? 'MetadataSemantics.sections.properties' : 'MetadataSemantics.sections.action'))) ?? [])
  const sources = computed(() => compatible.value.map(item => option(item, item.sourceName)))
  watch(memberId, () => { sourceId.value = undefined })
  watch([type, () => props.target, () => props.request, () => props.types, refresh, locale], async (_, __, cleanup) => {
    data.value = undefined
    memberId.value = sourceId.value = undefined
    error.value = loading.value = saving.value = false
    if (!type.value || !props.types.some(item => item.id === type.value)) return
    const controller = new AbortController()
    cleanup(() => controller.abort())
    loading.value = true
    try {
      const result = await readMapping(props.request, props.target, type.value, controller.signal)
      if (!controller.signal.aborted) data.value = result
    } catch {
      if (!controller.signal.aborted) error.value = true
    } finally {
      if (!controller.signal.aborted) loading.value = false
    }
  }, { immediate: true })

  async function submit(remove = false) {
    if (!data.value || !member.value || saving.value || (remove ? !direct.value : !source.value)) return
    const { binding } = data.value
    saving.value = true
    try {
      const draft = mappingDraft(binding, member.value, props.target.source, remove ? undefined : source.value)
      await saveMapping(props.request, binding.revision, draft)
      if (data.value?.binding === binding) saved()
    } catch {
      if (data.value?.binding === binding) error.value = true
    } finally {
      if (data.value?.binding === binding) saving.value = false
    }
  }
  return { type, data, members, memberId, sources, sourceId, direct, active, submit, saving, loading, error, refresh }
}
