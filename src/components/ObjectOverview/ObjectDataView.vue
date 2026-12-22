<script setup lang="ts">
import { computed, onErrorCaptured, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { objectOverviewMessages } from './messages'
import { useValueUnit } from '../../hooks/useValueUnit'
import type { ObjectValueContext, ObjectValueType } from '../../object-capability/types'
import { useObjectFieldRenderer } from '../../object-capability/useObjectFieldRenderer'
import FieldRendererDisplay from '../../field-renderers/FieldRendererDisplay.vue'
import { objectValuePresentation } from '../../object-capability/presentations'
import { booleanValue, childValueContext, dateValue, enumValueText, fieldPresentation, fieldRole, isBooleanCollection, isValueRecord, numericValueTypes, otherValueFields, presentationAttention, presentationValue, summaryValueFields, valueFields, valueSemantics, valueTableColumns, valueFieldName, VALUE_BATCH_SIZE, VALUE_PREVIEW_SIZE } from '../../object-capability/valueDisplay'
import type { ObjectMemberState } from '../../object-capability/useObjectCapabilities'
import { formatCompactNumber } from '../../utils/numberFormat'
import { provideObjectValueRenderer } from './recursiveRenderer'
import ObjectValueFields from './ObjectValueFields.vue'
import ObjectFileValue from './ObjectFileValue.vue'
import ObjectGeoPointValue from './ObjectGeoPointValue.vue'
import { geoPointValue } from '../../object-capability/geoPointValue'
import { isFileValueType } from '../../object-capability/fileValue'
import ObjectBooleanMatrix from './ObjectBooleanMatrix.vue'
import ObjectLinkView from './ObjectLinkView.vue'
import { objectLinks } from '../../object-capability/participation'
import { getPresentationIcon } from '../IconValue/objectMemberIcons'

provideObjectValueRenderer()
const props = withDefaults(defineProps<{ value?: unknown; metadata?: ObjectValueType; context?: ObjectValueContext; state?: ObjectMemberState['status']; compact?: boolean; emptyText?: string; defaultExpanded?: boolean }>(), { defaultExpanded: undefined })
const links = computed(() => objectLinks(props.value).filter(link => link.role || link.context))
defineEmits<{ retry: []; open: [object: import('../../object-capability/types').ObjectReference] }>()
const { t, locale } = useI18n({ useScope: 'local', messages: objectOverviewMessages })
const unit = useValueUnit(() => props.metadata?.unit)
const manualExpanded = ref(props.defaultExpanded), visibleCount = ref(VALUE_BATCH_SIZE)
const sensitive = computed(() => props.metadata?.type === 'password')
const role = computed(() => fieldRole(props.context?.field))
const hints = computed(() => fieldPresentation(props.context?.field))
const attention = computed(() => sensitive.value ? undefined : presentationAttention(props.value, props.context?.field))
const icon = computed(() => getPresentationIcon(hints.value.icon) || getPresentationIcon(attention.value))
const temporal = computed(() => props.metadata?.type === 'date' || ['observedAt', 'occurredAt', 'startedAt', 'endedAt', 'recordedAt'].includes(role.value || ''))
const numericTypes = numericValueTypes
const renderer = useObjectFieldRenderer(() => props.metadata, () => props.context || {})
const { context, renderContext, presentations: registry, definition: presentation } = renderer
const failed = ref(false)
const displayValue = computed(() => presentationValue(props.value, props.metadata))
const geoPoint = computed(() => props.metadata?.type === 'geoPoint' ? geoPointValue(displayValue.value) : undefined)
onErrorCaptured(() => { if (presentation.value && !failed.value) { failed.value = true; return false } })
watch([presentation, () => props.value], () => { failed.value = false })
const collection = computed(() => !sensitive.value && Array.isArray(props.value) ? props.value : undefined)
const enumValue = computed(() => props.metadata?.type === 'enum' && props.value && typeof props.value === 'object' && 'value' in props.value
  ? props.value as { value: unknown; text?: string } : undefined)
const record = computed(() => !sensitive.value && !enumValue.value && props.value !== null && !Array.isArray(props.value) && typeof props.value === 'object')
const entries = computed(() => record.value ? valueFields(props.value as Record<string, unknown>, props.metadata).filter(field => !links.value.length || field.id !== '$metadata') : [])
const summaryFields = computed(() => summaryValueFields(entries.value))
const primaryFields = computed(() => summaryFields.value.filter(field => fieldPresentation(field.metadata).primary === true).slice(0, VALUE_BATCH_SIZE))
const detailFields = computed(() => {
  const primary = new Set(primaryFields.value.map(field => field.id))
  return entries.value.filter(field => !primary.has(field.id))
})
const count = computed(() => collection.value?.length ?? entries.value.length)
const hasMore = computed(() => (collection.value?.length ?? detailFields.value.length) > visibleCount.value)
const booleanArray = computed(() => !!collection.value?.length && isBooleanCollection(collection.value.slice(0, visibleCount.value), props.metadata?.elementType))
const booleanMatrix = computed(() => booleanArray.value && !objectValuePresentation(props.context?.object?.type || props.context?.member?.ref.type, valueSemantics(undefined, props.metadata?.elementType), registry.value))
const rows = computed(() => collection.value?.slice(0, visibleCount.value).map((item, index) => ({ index, item })) || [])
const table = computed(() => props.metadata?.elementType?.type === 'object' && !isFileValueType(props.metadata.elementType) && !!props.metadata.elementType.properties?.length && rows.value.every(row => isValueRecord(row.item)))
const compactArray = computed(() => !!collection.value?.length && collection.value.length <= VALUE_PREVIEW_SIZE && !!props.metadata?.elementType?.type && !['array', 'object', 'unknown'].includes(props.metadata.elementType.type))
const expanded = computed(() => manualExpanded.value ?? (!props.context?.path?.length && (booleanArray.value || compactArray.value || table.value || !!props.metadata?.properties?.length && !entries.value.some(field => fieldPresentation(field.metadata).primary === true))))
function toggle(event: Event) {
  const open = (event.target as HTMLDetailsElement).open
  if (open !== expanded.value) manualExpanded.value = open
}
function showMore() { manualExpanded.value = true; visibleCount.value += VALUE_BATCH_SIZE }
const tableColumns = computed(() => [{ key: '__index', title: t('arrayIndex'), width: 64 }, ...valueTableColumns(props.metadata?.elementType, locale.value),
  ...(rows.value.some(row => isValueRecord(row.item) && Object.keys(otherValueFields(row.item, props.metadata?.elementType)).length) ? [{ key: '__other', title: t('otherFields') }] : [])])
const tableField = (key: unknown) => props.metadata?.elementType?.properties?.find(field => key === `field:${field.id}`)
const text = computed(() => {
  if (props.value === null || props.value === undefined) return props.emptyText || t('unknown')
  const type = props.metadata
  if (sensitive.value) return '••••••'
  const label = enumValueText(props.value, type, locale?.value)
  if (label !== undefined) return label
  const boolean = booleanValue(props.value, type)
  if (boolean !== undefined) return boolean ? type?.trueText ?? t('trueValue') : type?.falseText ?? t('falseValue')
  if (props.value === '') return t('emptyValue')
  if (temporal.value && (typeof props.value === 'number' || typeof props.value === 'string')) {
    const value = dateValue(props.value)
    if (value) return value.format('YYYY-MM-DD HH:mm:ss')
  }
  let numeric = props.value
  if (typeof numeric === 'string' && numericTypes.includes(type?.type || '')
    && /^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(numeric)) {
    const parsed = Number(numeric)
    if (Number.isFinite(parsed) && !(parsed === 0 && /[1-9]/.test(numeric.split(/[eE]/)[0]))
      && (!Number.isInteger(parsed) || Number.isSafeInteger(parsed))) numeric = parsed
  }
  if (props.compact && !['identifier', 'subjectId', 'modelId', 'observedProperty'].includes(role.value || '') && typeof numeric === 'number' && Number.isFinite(numeric)
    && (!type?.type || type.type === 'unknown' || numericTypes.includes(type.type))) {
    const scale = type?.scale
    return formatCompactNumber(numeric, locale?.value || undefined, typeof scale === 'number' ? scale : undefined)
  }
  return String(props.value)
})
</script>

<template>
  <span v-if="state === 'loading'" class="object-value__muted" role="status"><a-spin size="small" /> {{ t('loading') }}</span>
  <span v-else-if="state === 'failed'" class="object-value__muted" role="status">{{ t('loadFailed') }} <a-button type="link" size="small" @click="$emit('retry')">{{ t('retry') }}</a-button></span>
  <FieldRendererDisplay v-else-if="value != null && !sensitive && presentation?.display && !failed" :definition="presentation" :value="displayValue" :context="renderContext" @failed="failed = true" @open="!context.preview && $emit('open', $event)" />
  <ObjectGeoPointValue v-else-if="geoPoint" :value="displayValue" />
  <ObjectFileValue v-else-if="isFileValueType(metadata)" :value="value" />
  <div v-else-if="collection || record" class="object-value__structure" :class="{ 'is-expanded': expanded, 'object-value__structure--wide': expanded && !booleanMatrix && !compactArray }">
  <ObjectValueFields v-if="primaryFields.length" :fields="primaryFields" :value="value as Record<string, unknown>" :metadata="metadata" :context="context" @open="$emit('open', $event)" />
  <details v-if="collection || detailFields.length" :open="expanded" @toggle="toggle">
    <summary><span class="object-value__disclosure-icon" aria-hidden="true"><AIcon type="RightOutlined" /></span>{{ primaryFields.length ? t('moreFields', { count: detailFields.length }) : collection && expanded && hasMore ? t('shownItemCount', { shown: visibleCount, count }) : t('itemCount', { count }) }}</summary>
    <template v-if="expanded">
      <a-table v-if="table" class="object-value__table" size="small" :columns="tableColumns" :data-source="rows" :pagination="false" row-key="index" :scroll="{ x: 'max-content' }">
        <template #bodyCell="{ column, record: row }">
          <span v-if="column.key === '__index'">{{ row.index + 1 }}</span>
          <ObjectDataView v-else :value="tableField(column.key) ? row.item[tableField(column.key)!.id] : otherValueFields(row.item, metadata?.elementType)" :metadata="tableField(column.key)?.valueType" :context="tableField(column.key) ? childValueContext(childValueContext(context, row.index), tableField(column.key)!.id, tableField(column.key)) : childValueContext(context, row.index)" compact @open="$emit('open', $event)" />
        </template>
      </a-table>
      <ObjectBooleanMatrix v-else-if="collection && booleanMatrix" class="object-value__matrix" :values="collection.slice(0, visibleCount)" :metadata="metadata?.elementType" :context="context"><template #actions><a-button v-if="hasMore" class="object-value__more" type="text" size="small" @click="showMore">{{ t('showMore') }}</a-button></template></ObjectBooleanMatrix>
      <div v-else-if="collection" class="object-value__list" :class="{ 'object-value__list--compact': compactArray }">
        <div v-for="(item, index) in collection.slice(0, visibleCount)" :key="index" class="object-value__indexed">
          <small class="object-value__index">{{ index + 1 }}</small><ObjectDataView :value="item" :metadata="metadata?.elementType" :context="childValueContext(context, index)" compact @open="$emit('open', $event)" />
        </div>
      </div>
      <ObjectValueFields v-else class="object-value__fields" :fields="detailFields.slice(0, visibleCount)" :value="value as Record<string, unknown>" :metadata="metadata" :context="context" @open="$emit('open', $event)" />
      <a-button v-if="hasMore && !booleanMatrix" class="object-value__more" type="text" size="small" @click="showMore">{{ t('showMore') }}</a-button>
    </template>
  </details>
    <div v-if="!expanded && !primaryFields.length && !context?.path?.length" class="object-value__preview"><span v-for="field in summaryFields.slice(0, VALUE_PREVIEW_SIZE)" :key="field.id"><small>{{ valueFieldName(field.metadata, locale, field.id) }}</small><ObjectDataView :value="field.value" :metadata="field.metadata?.valueType" :context="childValueContext(context, field.id, field.metadata)" compact @open="$emit('open', $event)" /></span><span v-for="(item, index) in collection?.slice(0, VALUE_PREVIEW_SIZE)" :key="index"><small>{{ index + 1 }}</small><ObjectDataView :value="item" :metadata="metadata?.elementType" :context="childValueContext(context, index)" compact @open="$emit('open', $event)" /></span><small v-if="count > VALUE_PREVIEW_SIZE" class="object-value__remaining">{{ t('remainingItems', { count: count - VALUE_PREVIEW_SIZE }) }}</small></div>
  </div>
  <span v-else class="object-value" :class="[{ 'object-value--compact': compact, 'object-value__muted': value == null, 'object-value--primary': hints.primary === true, 'object-value--state': value != null && ['status', 'quality'].includes(role || '') }, attention && `object-value--${attention}`]" :aria-label="attention ? `${text} ${unit || ''} ${t(`attention_${attention}`)}` : undefined" :title="compact && !sensitive ? typeof value === 'number' || numericTypes.includes(metadata?.type || '') ? String(value ?? text) : text : undefined">
    <AIcon v-if="icon && !sensitive" :type="icon" aria-hidden="true" /><span class="object-value__text">{{ text }}</span><small v-if="unit && value != null && !temporal">{{ unit }}</small>
  </span>
  <ObjectLinkView v-for="(link, index) in links" :key="index" :link="link" @open="$emit('open', $event)" />
</template>

<style scoped>
.object-value { color: var(--ant-color-text, inherit); font-size: var(--object-value-font-size, 22px); font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.object-value--compact { display: inline-flex; align-items: baseline; max-width: 100%; min-width: 0; vertical-align: middle; font-size: var(--object-value-font-size, var(--ant-font-size, 14px)); }
.object-value--compact .object-value__text { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.object-value--compact small { flex-shrink: 0; white-space: nowrap; }
.object-value small { margin-inline-start: 6px; font-size: var(--ant-font-size-sm, 12px); font-weight: 400; color: var(--ant-color-text-secondary, var(--ink-2)); }
.object-value > .anticon { margin-inline-end: 6px; font-size: var(--ant-font-size, 14px); }
.object-value--primary { font-weight: 600; }
.object-value--state { padding: 2px 8px; border-radius: 4px; background: var(--ant-color-fill-quaternary, var(--bg-sunken)); font-size: var(--ant-font-size-sm, 12px); }
.object-value--info { color: var(--ant-color-info, var(--info)); }
.object-value--warning { color: var(--ant-color-warning, var(--warn)); }
.object-value--error { color: var(--ant-color-error, var(--err)); }
.object-value__muted { color: var(--ant-color-text-tertiary, var(--ink-2)); font-size: 13px; }
.object-value__structure { --object-value-font-size: var(--ant-font-size, 14px); display: flex; align-items: baseline; flex-wrap: wrap; gap: 6px 16px; min-width: 0; font-size: var(--ant-font-size, 14px); font-weight: 400; color: var(--ant-color-text, var(--ink-1)); }
.object-value__structure > .object-value-fields { flex-basis: 100%; }
.object-value__structure > details { flex: none; min-width: 0; max-width: 100%; }
.object-value__structure.is-expanded > details { flex-basis: 100%; }
.object-value__structure summary { display: flex; align-items: center; gap: 4px; width: fit-content; min-height: 24px; padding: 0 4px 0 0; border-radius: 4px; cursor: pointer; list-style: none; font-size: var(--ant-font-size-sm, 12px); font-weight: 400; color: var(--ant-color-text-secondary, var(--ink-2)); }
.object-value__structure summary::-webkit-details-marker { display: none; }
.object-value__disclosure-icon { flex: none; font-size: 10px; }
.object-value__structure > details[open] > summary .object-value__disclosure-icon { transform: rotate(90deg); }
.object-value__structure summary:hover { color: var(--ant-color-primary, var(--jet-theme-primary)); background: var(--ant-color-fill-quaternary, var(--bg-2)); }
.object-value__structure summary:focus-visible { outline: 2px solid var(--ant-color-primary, var(--jet-theme-primary)); outline-offset: 2px; }
.object-value__fields { margin-top: 12px; }
.object-value__list { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 10rem), 1fr)); gap: 8px; margin-top: 12px; }
.object-value__list--compact { grid-template-columns: repeat(auto-fit, minmax(min(100%, 6.5rem), 1fr)); }
.object-value__matrix { margin-top: 8px; }
.object-value__more { font-size: var(--ant-font-size-sm, 12px); font-weight: 400; color: var(--ant-color-text-secondary, var(--ink-2)); }
.object-value__more:hover { color: var(--ant-color-primary, var(--jet-theme-primary)); }
.object-value__indexed { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; min-width: 0; padding: 6px 10px; border-radius: 4px; background: var(--ant-color-fill-quaternary, var(--bg-sunken)); }
.object-value__index { color: var(--ant-color-text-secondary, var(--ink-2)); font-variant-numeric: tabular-nums; }
.object-value__preview { flex: 1; display: block; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.object-value__preview > span { display: inline-flex; align-items: baseline; gap: 6px; max-width: 100%; margin-inline-end: 12px; }
.object-value__preview small { color: var(--ant-color-text-secondary, var(--ink-2)); font-size: var(--ant-font-size-sm, 12px); }
.object-value__remaining { white-space: nowrap; }
.object-value__table { margin-top: 10px; }
</style>
