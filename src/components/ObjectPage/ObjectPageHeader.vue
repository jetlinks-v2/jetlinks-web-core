<script setup lang="ts">
import { computed, onBeforeUnmount, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import ObjectActions from '../ObjectOverview/ObjectActions.vue'
import ObjectOperationDialog from '../ObjectOverview/ObjectOperationDialog.vue'
import ObjectDataExplorer from '../ObjectOverview/ObjectDataExplorer.vue'
import type { ObjectContentEntry } from '../../object-capability/types'
import { dataCapabilityRegistry } from '../../data-capability/registry'
import { useDataCapabilityRequest } from '../../data-capability/request'
import type { DataCapabilityRuntime } from '../../data-capability/types'
import { objectCapabilitiesApi } from '../../object-capability/api'
import { objectCapabilityId, objectMembers, sameObjectMember } from '../../object-capability/metadata'
import { resolveObjectTargets } from '../../object-capability/provider'
import { selectionKey } from '../../object-capability/dashboard'
import type { ObjectReference } from '../../object-capability/types'
import type { ObjectPageHeaderItem, ObjectPageProps } from '../../types/object-page'
import { createUuid } from '../../utils/uuid'

const props = defineProps<{ items: readonly ObjectPageHeaderItem[]; context: ObjectPageProps }>()
const emit = defineEmits<{ open: [object: ObjectReference] }>()
const request = useDataCapabilityRequest()
const { t } = useI18n({ useScope: 'local', messages: {
  zh: { unavailable: '部分操作暂不可用，重试' },
  en: { unavailable: 'Some operations are unavailable. Retry' },
  ja: { unavailable: '一部の操作を利用できません。再試行' },
} })
const items = computed(() => {
  const seen = new Set<string>(), conflicts = new Set<string>()
  for (const item of props.items) { if (seen.has(item.id)) conflicts.add(item.id); seen.add(item.id) }
  if (conflicts.size) console.warn('Conflicting object page header entries', [...conflicts])
  return props.items.filter(item => item.id && !conflicts.has(item.id))
})
const navigation = computed(() => items.value.flatMap(item => {
  if (item.kind !== 'navigation') return []
  const target = item.target(props.context)
  return target && typeof target.type === 'string' && target.type.trim() && typeof target.id === 'string' && target.id.trim()
    ? [{ id: item.id, label: item.label(), target }] : []
}))
const selections = computed(() => [...new Map(items.value.flatMap(item => item.kind === 'operation' ? item.selection(props.context) || [] : [])
  .map(selection => [selectionKey(selection), selection])).values()])
const disabled = computed(() => props.context.preview || !props.context.active)
const entries = shallowRef<ObjectContentEntry[]>([]), selected = shallowRef<ObjectContentEntry>()
const loading = shallowRef(false), failed = shallowRef(false)
let generation = 0, controller = new AbortController(), runtime: DataCapabilityRuntime | undefined
const getRuntime = () => runtime
async function load() {
  const token = ++generation
  controller.abort(); controller = new AbortController()
  void runtime?.dispose(); runtime = undefined
  entries.value = []; selected.value = undefined; failed.value = false; loading.value = false
  if (!props.context.active || !selections.value.length) return
  const signal = controller.signal
  const context = { request, attributes: { object: props.context.object }, parameters: { ...props.context.parameters, object: props.context.object, profile: props.context.profile } }
  runtime = dataCapabilityRegistry.createRuntime({ ...context, runtimeId: `object-page-header:${createUuid()}` })
  loading.value = true
  const resolved = await Promise.all(selections.value.map(async selection => {
    try {
      const ref = selection.member.kind === 'action' && 'operation' in selection.binding ? selection.binding.operation
        : selection.member.kind === 'query' && 'source' in selection.binding ? selection.binding.source : undefined
      if (!ref || ref.capabilityId !== objectCapabilityId(selection.member)) throw new Error('Invalid object operation selection')
      const targets = await resolveObjectTargets(ref.config, context, signal)
      if (!targets.objects.length || selection.member.kind === 'action' && (targets.limited || targets.objects.length !== 1))
        throw new Error('Unavailable operation target')
      const members = await Promise.all(targets.objects.map(async object => objectMembers(object.type,
        await objectCapabilitiesApi(context).models(object.type, object.id, signal)).find(member => sameObjectMember(member.ref, selection.member))))
      if (members.some(member => !member)) throw new Error('Unavailable object operation')
      return { selection, member: members[0], state: { status: 'ready' as const } }
    } catch {
      if (token === generation) failed.value = true
    }
  }))
  if (token !== generation) return
  entries.value = resolved.filter((entry): entry is NonNullable<typeof entry> => !!entry)
  loading.value = false
}
watch(() => [selections.value, props.context.object.type, props.context.object.id, props.context.parameters,
  props.context.active, props.context.preview, props.context.refreshKey], load, { immediate: true })
onBeforeUnmount(() => { generation++; controller.abort(); void runtime?.dispose() })
function choose(entry: ObjectContentEntry) { if (!disabled.value) selected.value = entry }
</script>
<template>
  <div v-if="navigation.length || entries.length || loading || failed" class="object-page-header">
    <a-button v-for="item in navigation" :key="item.id" type="link" :disabled="disabled" @click="!disabled && emit('open', item.target)">{{ item.label }}</a-button>
    <ObjectActions v-if="entries.length" :entries="entries" :disabled="disabled" inline @choose="choose" />
    <a-spin v-if="loading" size="small" />
    <a-button v-if="failed" type="link" :disabled="disabled" @click="load">{{ t('unavailable') }}</a-button>
    <ObjectOperationDialog v-if="selected?.member?.ref.kind === 'action' && !disabled" :entry="selected" :object="context.object" :runtime="getRuntime" @close="selected = undefined" />
    <ObjectDataExplorer v-if="selected?.member?.ref.kind === 'query' && !disabled" :entry="selected" :object="context.object" :runtime="getRuntime" @close="selected = undefined" />
  </div>
</template>
<style scoped>
.object-page-header { display:flex; align-items:center; flex-wrap:wrap; gap:var(--space-2); min-width:0; }
</style>
