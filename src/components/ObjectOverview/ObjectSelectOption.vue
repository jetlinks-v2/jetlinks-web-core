<script setup lang="ts">
import { computed } from 'vue'
import SelectOption from '../SelectOption/index.vue'
import ObjectTypeIcon from '../IconValue/ObjectTypeIcon.vue'
import ObjectDataView from './ObjectDataView.vue'
import { useObjectPresentationRegistry } from '../../object-capability/useObjectPresentationRegistry'
import { objectPresentation } from '../../object-capability/presentations'
import type { RelationObjectData } from '../../types/relation'
import type { ObjectPropertyMetadata } from '../../object-capability/types'
const props = defineProps<{ type: string; row: RelationObjectData; display?: { value: unknown; metadata: ObjectPropertyMetadata }; compact?: boolean; hideIdentifier?: boolean }>()
const registry = useObjectPresentationRegistry()
const presentation = computed(() => objectPresentation(props.type, registry.value))
const subtitle = computed(() => presentation.value?.directorySubtitle?.(props.row) || (!props.hideIdentifier && props.row.name && props.row.name !== props.row.id ? props.row.id : undefined))
const summary = computed(() => presentation.value?.fields.filter(field => field.surface !== 'detail' && field.property && props.row[field.property] != null).flatMap(field => {
  const value = props.row[field.property!]
  const formatted = field.format?.(value)
  return formatted || typeof value !== 'object' ? [{ key: field.key, label: field.label(), text: formatted?.text ?? String(value) }] : []
}) || [])
</script>
<template>
  <SelectOption class="object-select-option" :class="{ 'is-compact': compact }" :label="row.name || row.id" :description="subtitle"
    :title="compact ? [row.name || row.id, subtitle, ...summary.map(field => `${field.label}: ${field.text}`)].filter(Boolean).join('\n') : undefined">
    <template #icon><ObjectTypeIcon :type-id="type" /></template>
    <template v-if="subtitle || summary.length || display" #description>
      <span class="object-select-option__details"><span v-if="subtitle" class="object-select-option__subtitle">{{ subtitle }}</span><span v-if="summary.length" class="object-select-option__summary"><span v-for="field in summary" :key="field.key">{{ field.label }}: {{ field.text }}</span></span><ObjectDataView v-if="display" :value="display.value" :metadata="display.metadata.valueType" :context="{ object: { type, id: row.id }, field: display.metadata }" compact /></span>
    </template>
  </SelectOption>
</template>
<style scoped>
.object-select-option__details { display: flex; flex-wrap: wrap; gap: 4px 10px; }
.object-select-option__summary { display: contents; }
.object-select-option.is-compact { min-width:0; max-width:100%; padding:0; }
.object-select-option.is-compact :deep(.select-option__text) { flex:1; min-width:0; }
.object-select-option.is-compact :deep(.select-option__text > span) { line-height:20px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.is-compact .object-select-option__details { display:grid; gap:2px; line-height:16px; }
.is-compact .object-select-option__subtitle,.is-compact .object-select-option__summary { display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.is-compact .object-select-option__summary > span + span { margin-inline-start:10px; }
</style>
