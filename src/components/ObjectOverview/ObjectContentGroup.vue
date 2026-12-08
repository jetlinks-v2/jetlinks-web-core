<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onErrorCaptured, ref, watch } from 'vue'
import type { ObjectReadingPosition } from './readingLayout'
import { useIntersectionObserver, useResizeObserver } from '@vueuse/core'
import { useI18n } from 'vue-i18n'
import { InfoCircleOutlined, HistoryOutlined, DownOutlined } from '@ant-design/icons-vue'
import ObjectContentValue from './ObjectContentValue.vue'
import ObjectActions from './ObjectActions.vue'
import ObjectSectionBody from './ObjectSectionBody.vue'
import { useObjectPresentationRegistry } from '../../object-capability/useObjectPresentationRegistry'
import { fieldPresentation, isValueRecord, memberValueType } from '../../object-capability/valueDisplay'
import type { ObjectSectionPresentation } from '../../types/object-presentation'
import ObjectOperationDialog from './ObjectOperationDialog.vue'
import ObjectDataExplorer from './ObjectDataExplorer.vue'
import { objectDataAccess } from '../../object-capability/dataAccess'
import { objectOverviewMessages } from './messages'
import { selectionKey } from '../../object-capability/dashboard'
import { objectMemberContentGroup } from '../../object-capability/content'
import type { DataCapabilityRuntime, OperationEvent } from '../../data-capability/types'
import type { ObjectMemberState } from '../../object-capability/useObjectCapabilities'
import type { ObjectMember, ObjectMemberPresentation, ObjectMemberSelection, ObjectReference } from '../../object-capability/types'

export interface ObjectContentEntry {
  selection: ObjectMemberSelection
  member?: ObjectMember
  presentation?: ObjectMemberPresentation
  state: ObjectMemberState
  related?: boolean
}
const props = defineProps<{ title?: string; object?: ObjectReference; section?: ObjectSectionPresentation; entries: ObjectContentEntry[]; openOperation?: (entry: ObjectContentEntry) => void; preview?: boolean; appearance?: 'card' | 'section' | 'embedded'; collapsible?: boolean; position?: ObjectReadingPosition; runtime: () => DataCapabilityRuntime | undefined }>()
useObjectPresentationRegistry()
const emit = defineEmits<{ retry: []; add: []; open: [object: ObjectReference]; operation: [event: OperationEvent]; 'content-height': [height: number]; position: [position: ObjectReadingPosition]; visible: [selections: ObjectMemberSelection[]] }>()
const body = ref<HTMLElement>()
const actionGroup = computed(() => !props.section?.component && props.section?.layout !== 'table' && props.entries.length > 0 && props.entries.every(entry => entry.selection.member.kind === 'action'))
const content = ref<HTMLElement>()
const intersecting = ref(false)
useIntersectionObserver(body, ([entry]) => { intersecting.value = !!entry?.isIntersecting })
// Natural content excludes the assigned card height, avoiding a resize feedback loop.
useResizeObserver([body, content], () => {
  if (!body.value) return
  if (search.value.trim()) return
  if (actionGroup.value || props.collapsible || props.appearance !== 'section') emit('content-height', body.value.offsetHeight + (props.collapsible || actionGroup.value && props.appearance === 'section' ? 2 : 34))
  else if (content.value && viewport.value) emit('content-height', body.value.offsetHeight - viewport.value.offsetHeight + content.value.offsetHeight + 2)
})
const { t } = useI18n({ useScope: 'local', messages: objectOverviewMessages })
const active = ref<string>()
const selectedDataKey = ref<string>()
const selectedData = computed(() => selectedDataKey.value ? props.entries.find(entry => selectionKey(entry.selection) === selectedDataKey.value) : undefined)
const search = ref('')
const expanded = ref(false)
const references = computed(() => props.entries.filter(entry => objectMemberContentGroup(entry.member) === 'references'))
const observations = computed(() => props.section?.layout === 'readings' || ((!props.section?.layout || props.section.layout === 'auto') && props.appearance === 'section' && props.entries.length > 0 && props.entries.every(entry => objectMemberContentGroup(entry.member) === 'observations')))
const automaticReadings = computed(() => observations.value && !props.section?.component && (!props.section?.layout || props.section.layout === 'auto'))
const statuses = computed(() => props.entries.length > 0 && props.entries.every(entry => objectMemberContentGroup(entry.member) === 'status'))
const featured = (entry: ObjectContentEntry) => fieldPresentation(entry.member?.metadata).primary === true
const ordered = computed(() => {
  if (!automaticReadings.value) return props.entries
  const primary = props.entries.filter(featured)
  return primary.length ? [...primary, ...props.entries.filter(entry => !featured(entry))] : props.entries
})
let beforeSearch: ObjectReadingPosition | undefined
const renderFailed = ref(false)
const viewport = ref<HTMLElement>()
const tail = ref<HTMLElement>()
const READING_BATCH_SIZE = 20
const visibleCount = ref(Math.max(READING_BATCH_SIZE, props.position?.visible || READING_BATCH_SIZE))
let desiredPosition = props.position, restoring = !!desiredPosition, scrolled = false
async function restorePosition() {
  const element = viewport.value
  if (!restoring || !element || displayed.value.some(entry => entry.state.status === 'loading')) return
  visibleCount.value = Math.max(READING_BATCH_SIZE, desiredPosition?.visible || READING_BATCH_SIZE)
  await nextTick()
  if (!element.clientHeight) return
  element.scrollTop = desiredPosition?.top || 0
  await nextTick()
  restoring = false
}
const filtered = computed(() => {
  const keyword = search.value.trim().toLocaleLowerCase()
  const entries = props.collapsible && !expanded.value ? [] : ordered.value
  return keyword ? entries.filter(entry => [entry.presentation?.label?.(), entry.member?.name, entry.member?.sourceName,
    (entry.member?.metadata as import('../../object-capability/types').ObjectPropertyMetadata)?.valueType?.unit]
    .some(value => typeof value === 'string' && value.toLocaleLowerCase().includes(keyword))) : entries
})
const displayed = computed(() => props.appearance === 'section' && !actionGroup.value ? filtered.value.slice(0, visibleCount.value) : filtered.value)
watch([intersecting, displayed, references, () => props.preview], () => {
  const entries = props.collapsible && !expanded.value ? references.value : displayed.value
  emit('visible', !props.preview && intersecting.value ? entries.map(entry => entry.selection) : [])
}, { immediate: true, flush: 'post' })
onBeforeUnmount(() => emit('visible', []))
const hasMore = computed(() => displayed.value.length < filtered.value.length)
watch(search, (value, previous) => {
  if (!previous.trim()) beforeSearch = { top: viewport.value?.scrollTop || 0, visible: visibleCount.value }
  visibleCount.value = READING_BATCH_SIZE
  if (!value.trim() && beforeSearch) { desiredPosition = beforeSearch; restoring = true; void restorePosition() }
  else void nextTick(() => { if (viewport.value) viewport.value.scrollTop = 0 })
})
useIntersectionObserver(tail, ([entry]) => {
  if (entry?.isIntersecting && hasMore.value) visibleCount.value += READING_BATCH_SIZE
}, { root: viewport, rootMargin: '0px 0px 120px 0px' })
onErrorCaptured(() => { renderFailed.value = true; return false })
watch(() => props.entries.map(entry => selectionKey(entry.selection)).sort().join('|'), () => {
  renderFailed.value = false
  if (!selectedData.value) selectedDataKey.value = undefined
  visibleCount.value = Math.max(READING_BATCH_SIZE, props.position?.visible || READING_BATCH_SIZE)
  if (!restoring) void nextTick(() => { if (viewport.value) viewport.value.scrollTop = props.position?.top || 0 })
})
watch(() => props.position, value => {
  if (!scrolled && value) { desiredPosition = value; restoring = true; void restorePosition() }
})
watch([viewport, () => displayed.value.some(entry => entry.state.status === 'loading'), () => props.preview], restorePosition, { flush: 'post' })
watch(visibleCount, () => { void nextTick(rememberPosition) })
function rememberPosition() {
  if (!search.value.trim() && !restoring && viewport.value?.clientHeight) {
    scrolled = true
    emit('position', { top: viewport.value.scrollTop, visible: visibleCount.value })
  }
}
const activeEntry = computed(() => active.value ? props.entries.find(entry => selectionKey(entry.selection) === active.value) : undefined)
watch(() => props.preview, preview => { if (preview) { active.value = undefined; selectedDataKey.value = undefined } })
const multipleSources = computed(() => new Set(props.entries.map(entry => entry.member?.ref.providerId).filter(Boolean)).size > 1)
const ambiguousNames = computed(() => {
  const names = new Map<string, number>()
  for (const entry of props.entries) {
    const name = entry.member?.name || entry.selection.member.id
    names.set(name, (names.get(name) || 0) + 1)
  }
  return new Set([...names].filter(([, count]) => count > 1).map(([name]) => name))
})
const showSource = (entry: ObjectContentEntry) => multipleSources.value && ambiguousNames.value.has(entry.member?.name || entry.selection.member.id)
const structured = (entry: ObjectContentEntry) => ['array', 'object'].includes(memberValueType(entry.member?.metadata)?.type || '')
  || entry.related || Array.isArray(entry.state.value) || (isValueRecord(entry.state.value) && memberValueType(entry.member?.metadata)?.type !== 'enum')
function inspect(selection: ObjectMemberSelection) {
  const entry = displayed.value.find(entry => rowKey(entry) === selectionKey(selection))
  if (!props.preview && entry && objectDataAccess(entry.member)) selectedDataKey.value = rowKey(entry)
}
function invoke(selection: ObjectMemberSelection) {
  if (props.preview) return
  const entry = displayed.value.find(entry => selectionKey(entry.selection) === selectionKey(selection))
  if (entry?.member?.ref.kind !== 'action') return
  if (props.openOperation) props.openOperation(entry)
  else active.value = selectionKey(selection)
}
const tableColumns = computed(() => [{ key: 'name', title: t('fieldName') }, { key: 'value', title: t('currentValue') }])
const sourceNames = computed(() => [...new Set(props.entries.map(entry => entry.member?.sourceName).filter(Boolean))].join(' / '))
const rowKey = (entry: ObjectContentEntry) => selectionKey(entry.selection)
const entryLabel = (entry: ObjectContentEntry) => entry.presentation?.label?.() || entry.member?.name || entry.selection.member.id
const { t: meaningText } = useI18n({ useScope: 'global' })
const valueKind = (entry: ObjectContentEntry) => {
  const type = memberValueType(entry.member?.metadata)
  const value = entry.member?.metadata?.expands?.valueKind ?? type?.expands?.valueKind
    ?? (type?.type === 'array' ? type.elementType?.expands?.valueKind : undefined)
  return typeof value !== 'string' || !value.trim() ? undefined : ['observed', 'calculated', 'forecast', 'nominal', 'setpoint'].includes(value)
    ? meaningText(`MetadataSemantics.valueKinds.${value}`) : value
}
const entryHelp = (entry: ObjectContentEntry) => [entry.member?.description, multipleSources.value && entry.member?.sourceName ? t('source', { name: entry.member.sourceName }) : undefined].filter(Boolean).join('\n')
</script>
<template>
  <section class="object-content-group" :class="{ 'object-content-group--section': appearance === 'section', 'object-content-group--embedded': appearance === 'embedded', 'object-content-group--observations': observations, 'object-content-group--statuses': statuses, 'object-content-group--actions': actionGroup, 'object-content-group--collapsible': collapsible, 'is-expanded': expanded }">
    <div ref="body" class="object-content-group__body">
    <header v-if="appearance !== 'embedded'">
      <strong>{{ title }}</strong>
      <div v-if="collapsible && !expanded && references.length" class="object-content-group__summary">
        <span v-for="entry in references" :key="selectionKey(entry.selection)">
          <span class="object-content-group__summary-label">{{ entryLabel(entry) }}</span>
          <ObjectContentValue :entry="entry" :object="object" :preview="preview" compact @retry="$emit('retry')" @open="$emit('open', $event)" />
        </span>
      </div>
      <a-input-search v-if="observations" v-model:value="search" allow-clear size="small" class="object-content-group__search" :placeholder="t('searchReadings')" :aria-label="t('searchReadings')" />
      <a-button v-if="collapsible" type="text" size="small" :aria-expanded="expanded" @click="expanded = !expanded">{{ t(expanded ? 'collapseDetails' : 'expandDetails') }}<DownOutlined :rotate="expanded ? 180 : 0" /></a-button>
      <slot name="actions" />
    </header>
    <a-alert v-if="renderFailed" type="warning" :message="t('unavailable')"><template #action><a-button @click="renderFailed = false">{{ t('retry') }}</a-button></template></a-alert>
    <a-empty v-else-if="!entries.length" :description="t('empty')" :image="undefined"><a-button v-if="preview" type="link" @click="$emit('add')">{{ t('add') }}</a-button></a-empty>
    <ObjectActions v-else-if="actionGroup && (!collapsible || expanded)" :key="object?.type + ':' + object?.id" :entries="entries" :disabled="preview" @choose="entry => invoke(entry.selection)" />
    <div v-else-if="displayed.length || !collapsible" ref="viewport" class="object-content-group__viewport" @scroll="rememberPosition" :role="appearance === 'section' ? 'region' : undefined" :tabindex="appearance === 'section' ? 0 : undefined" :aria-label="title">
    <a-empty v-if="search.trim() && !filtered.length" :description="t('noMatches')" />
    <div v-else ref="content" class="object-content-group__content">
    <span v-if="section?.component && displayed.some(entry => entry.state.status === 'loading')" class="object-content-group__source" role="status"><a-spin size="small" />{{ t('loading') }}</span>
    <a-alert v-if="section?.component && displayed.some(entry => entry.state.status === 'failed' || entry.state.refreshError)" type="warning" :message="t('dataLoadFailed')"><template #action><a-button type="link" @click="$emit('retry')">{{ t('retry') }}</a-button></template></a-alert>
    <a-alert v-if="section?.component && displayed.some(entry => entry.related && (entry.state.value as import('../../object-capability/types').ObjectCapabilityValue)?.limited)" type="info" :message="t('limited')" />
    <ObjectSectionBody :object="object" :section="section" :entries="displayed" :preview="preview" @open="$emit('open', $event)" @inspect="inspect" @invoke="invoke">
    <a-table v-if="section?.layout === 'table'" :data-source="displayed" :columns="tableColumns" :row-key="rowKey" :pagination="false" size="small">
      <template #bodyCell="{ column, index }">
        <span v-if="column.key === 'name'">{{ entryLabel(displayed[index]) }}</span>
        <div v-else><ObjectContentValue :entry="displayed[index]" :object="object" :preview="preview" compact @action="invoke(displayed[index].selection)" @retry="$emit('retry')" @open="$emit('open', $event)" /><a-button v-if="objectDataAccess(displayed[index].member)" type="link" size="small" :disabled="preview" @click="inspect(displayed[index].selection)">{{ t('historyAndStats') }}</a-button></div>
      </template>
    </a-table>
    <a-list v-else-if="observations" :class="{ 'object-content-group__reading-cards': automaticReadings }" :data-source="displayed" :row-key="rowKey" size="small" :aria-label="title">
      <template #renderItem="{ item: entry }">
        <a-list-item :class="{ 'object-content-group__structured': structured(entry) }">
          <a-list-item-meta>
            <template #title><div class="object-content-group__observation-name"><span>{{ entryLabel(entry) }}</span><small v-if="valueKind(entry)" class="object-content-group__meaning">{{ valueKind(entry) }}</small><a-tooltip v-if="entryHelp(entry)" :title="entryHelp(entry)" :trigger="['hover', 'focus']"><InfoCircleOutlined tabindex="0" :aria-label="entryHelp(entry)" /></a-tooltip></div></template>
            <template v-if="showSource(entry)" #description><small class="object-content-group__source">{{ entry.member?.sourceName }}</small></template>
          </a-list-item-meta>
          <ObjectContentValue v-if="structured(entry)" :entry="entry" :object="object" :preview="preview" compact @action="invoke(entry.selection)" @retry="$emit('retry')" @open="$emit('open', $event)" />
          <template #extra><div class="object-content-group__reading-tools"><ObjectContentValue v-if="!structured(entry)" class="object-content-group__reading-value" :entry="entry" :object="object" :preview="preview" compact @action="invoke(entry.selection)" @retry="$emit('retry')" @open="$emit('open', $event)" /><a-tooltip :title="t('historyAndStats')"><a-button v-if="objectDataAccess(entry.member)" type="text" size="small" :disabled="preview" :aria-label="t('inspectReading', { name: entry.member?.name })" @click="inspect(entry.selection)"><HistoryOutlined /></a-button></a-tooltip></div></template>
        </a-list-item>
      </template>
    </a-list>
    <div v-else class="object-content-group__items">
      <article v-for="entry in displayed" :key="selectionKey(entry.selection)" class="object-content-group__item" :class="{ 'object-content-group__structured': structured(entry) }">
        <div class="object-content-group__label">
          <span>{{ entryLabel(entry) }}</span>
          <small v-if="valueKind(entry)" class="object-content-group__meaning">{{ valueKind(entry) }}</small>
          <a-tooltip v-if="entryHelp(entry)" :title="entryHelp(entry)" :trigger="['hover', 'focus']"><InfoCircleOutlined tabindex="0" :aria-label="entryHelp(entry)" /></a-tooltip>
        </div>
        <ObjectContentValue :entry="entry" :object="object" :preview="preview" :compact="appearance === 'section' || objectMemberContentGroup(entry.member) !== 'observations'" @action="invoke(entry.selection)" @retry="$emit('retry')" @open="$emit('open', $event)" />
        <a-button v-if="objectDataAccess(entry.member)" type="link" size="small" :disabled="preview" :aria-label="t('inspectReading', { name: entry.member?.name })" @click="selectedDataKey = selectionKey(entry.selection)">{{ t('historyAndStats') }}</a-button>
        <small v-if="appearance === 'section' && showSource(entry)" class="object-content-group__source">{{ entry.member?.sourceName }}</small>
      </article>
    </div>
    </ObjectSectionBody>
    </div>
    <div v-if="hasMore" ref="tail" class="object-content-group__tail" role="status">{{ t('loading') }}</div>
    </div>
    <p v-if="observations && multipleSources && sourceNames" class="object-content-group__evidence"><span>{{ t('source', { name: sourceNames }) }}</span></p>
    <slot name="footer" />
    <ObjectOperationDialog :entry="!preview && !renderFailed ? activeEntry : undefined" :object="object" :runtime="runtime" @close="active = undefined" @operation="emit('operation', $event)" />
    <ObjectDataExplorer :entry="selectedData" :object="object" :runtime="runtime" @close="selectedDataKey = undefined" />
    </div>
  </section>
</template>
<style scoped>
.object-content-group__meaning { font-size:var(--fs-12); font-weight:400; color:var(--ink-2); background:var(--jet-theme-bg-layout); border-radius:var(--radius-sm,4px); padding:1px 6px; white-space:nowrap; }
.object-content-group { container-type: inline-size; box-sizing: border-box; height: 100%; overflow: auto; padding: 16px; border: 1px solid var(--ant-color-border-secondary, var(--line)); border-radius: 8px; background: var(--bg-trans-8, var(--ant-color-bg-container, var(--bg))); }
.object-content-group__body > header { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; }
.object-content-group__items { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 140px), 1fr)); gap: 16px; }
.object-content-group__label { display: flex; align-items: baseline; gap: 6px; margin-bottom: 8px; color: var(--ant-color-text-secondary, var(--ink-2)); font-size: 12px; overflow-wrap: anywhere; }
.object-content-group__label .anticon { color: var(--ant-color-text-tertiary, inherit); }
.object-content-group__item,.object-content-group__value { min-width: 0; }
.object-content-group__source { display: flex; grid-column: 1 / -1; flex-wrap: wrap; gap: 4px 12px; font-size: var(--ant-font-size-sm, 12px); color: var(--ant-color-text-secondary, var(--ink-2)); }
.object-content-group--section { min-height: 0; overflow: hidden; padding: 0; }
.object-content-group--section .object-content-group__body { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.object-content-group--actions .object-content-group__body { height:auto; display:flex; flex-direction:row; align-items:center; gap:16px; }
.object-content-group--actions .object-content-group__body > header { flex:none; max-width:30%; min-width:0; padding:0; margin:0; border:0; }
.object-content-group--actions .object-content-group__body > header > strong { display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.object-content-group--actions .object-actions { flex:1; padding:0; }
.object-content-group--actions.object-content-group--section { padding:16px; }
.object-content-group--section .object-content-group__body > header { flex: none; padding: 12px 16px; margin: 0; border-bottom: 1px solid var(--line); font-size: 14px; }
.object-content-group--section .object-content-group__viewport { flex: 1; min-height: 0; padding: 12px 16px; overflow: auto; overflow-anchor: none; overscroll-behavior: contain; scrollbar-gutter: stable; }
.object-content-group--section .object-content-group__evidence { flex: none; margin: 0; padding: 8px 16px; border-top: 1px solid var(--line); }
.object-content-group__viewport:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.object-content-group__tail { padding: 12px 0; color: var(--ink-2); font-size: var(--ant-font-size-sm, 12px); }
.object-content-group--section .object-content-group__items { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 140px), 1fr)); gap: 18px 20px; }
.object-content-group--section .object-content-group__item { display: flex; flex-direction: column; gap: 4px; }
.object-content-group--section .object-content-group__label { margin-bottom: 0; align-items: baseline; font-size: var(--ant-font-size-sm, 12px); }
.object-content-group--observations { --object-value-font-size: inherit; }
.object-content-group--observations .object-content-group__viewport { padding: 0; }
.object-content-group__observation-name { display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px; color: var(--ant-color-text-secondary, var(--ink-2)); }
.object-content-group__reading-value { --object-value-font-size: var(--ant-font-size-lg, 16px); max-width: 45%; margin-inline-start: var(--space-4, 16px); text-align: end; font-weight: 600; }
.object-content-group__reading-tools { display:flex; align-items:center; justify-content:flex-end; gap:4px; min-width:0; max-width:100%; }
.object-content-group__reading-tools .object-content-group__reading-value { max-width:100%; margin-inline-start:0; }
.object-content-group__search { width:180px; max-width:100%; }
.object-content-group__evidence { display: flex; flex-wrap: wrap; gap: 4px 12px; margin: 10px 0 0; color: var(--ant-color-text-secondary, var(--ink-2)); font-size: var(--ant-font-size-sm, 12px); }
.object-content-group--observations :deep(.ant-list-items) { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 32rem), 1fr)); }
.object-content-group--observations :deep(.ant-list-item) { display: grid; grid-template-columns: minmax(0, 1fr) fit-content(45%); min-width: 0; padding: 14px 20px; gap: 8px 20px; border-bottom: 1px solid var(--ant-color-border-secondary, var(--line)); align-content: start; align-items: center; }
.object-content-group--observations :deep(.ant-list-item-meta) { min-width: 0; margin: 0; }
.object-content-group--observations :deep(.ant-list-item-meta-title) { margin: 0; font-size: var(--ant-font-size, 14px); line-height: 1.6; font-weight: 400; color: var(--ant-color-text-secondary, var(--ink-2)); }
.object-content-group--observations :deep(.ant-list-item-extra) { grid-column: 2; min-width: 0; max-width: none; margin-inline-start: 0; }
.object-content-group__observation-name > .anticon { font-size: var(--ant-font-size, 14px); color: var(--ant-color-text-secondary, var(--ink-2)); }
.object-content-group__reading-tools :deep(.ant-btn) { color: var(--ant-color-text-secondary, var(--ink-2)); }
.object-content-group__reading-cards { padding: 16px; }
.object-content-group__reading-cards :deep(.ant-list-items) { grid-template-columns: repeat(auto-fill, minmax(min(100%, 15rem), 1fr)); gap: 12px; }
.object-content-group__reading-cards :deep(.ant-list-item) { min-height: 112px; padding: 14px 16px; border: 1px solid var(--ant-color-border-secondary, var(--line)); border-radius: var(--ant-border-radius, 6px); grid-template-columns: minmax(0, 1fr) auto; align-content: start; row-gap: 12px; }
.object-content-group__reading-cards :deep(.ant-list-item-extra) { grid-column: 1 / -1; grid-row: 2; }
.object-content-group__reading-cards .object-content-group__reading-tools { grid-column: 1 / -1; grid-row: 2; justify-content: space-between; }
.object-content-group__reading-cards .object-content-group__reading-value { --object-value-font-size: var(--ant-font-size-heading-3, 24px); text-align: start; }
.object-content-group__reading-cards :deep(.object-content-group__structured) { grid-column: auto; }
.object-content-group__reading-cards :deep(.object-content-group__structured .ant-list-item-extra) { grid-column: 2; grid-row: 1; }
.object-content-group__reading-cards :deep(.object-content-group__structured) > .object-content-group__reading-tools { grid-column: 2; grid-row: 1; }
.object-content-group--statuses .object-content-group__item { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: baseline; gap: 8px; padding: 8px 0; border-bottom: 1px solid var(--ant-color-border-secondary, var(--line)); }
.object-content-group--statuses .object-content-group__label { margin: 0; }
.object-content-group--collapsible .object-content-group__body { height: auto; }
.object-content-group--collapsible { overflow: auto; }
.object-content-group--collapsible .object-content-group__viewport { flex: none; max-height: 20rem; }
.object-content-group--collapsible .object-content-group__items { grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr)); }
.object-content-group--collapsible:not(.is-expanded) .object-content-group__body > header { border-bottom: 0; }
.object-content-group--embedded { height: auto; overflow: visible; border: 0; border-radius: 0; background: transparent; padding: 12px 16px; }
.object-content-group__summary { display: flex; flex: 1; flex-wrap: wrap; gap: 8px 16px; min-width: 0; }
.object-content-group__summary > span { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; min-width: 0; }
.object-content-group__summary-label { color: var(--ink-2); font-size: var(--ant-font-size-sm, 12px); }
.object-content-group__structured { grid-column: 1 / -1; }
.object-content-group--observations :deep(.object-content-group__structured) { grid-column: auto; }
.object-content-group--observations :deep(.object-content-group__structured .ant-list-item-meta-title) { color: var(--ant-color-text, var(--ink-1)); font-weight: 500; }
.object-content-group__structured .object-content-group__observation-name { color: var(--ant-color-text, var(--ink-1)); }
.object-content-group__structured > .object-content-value { min-width: 0; grid-column: 1 / -1; grid-row: 2; width: 100%; }
.object-content-group--observations :deep(.object-content-group__structured:has(.object-value__structure--wide)) { grid-column: 1 / -1; }
</style>
