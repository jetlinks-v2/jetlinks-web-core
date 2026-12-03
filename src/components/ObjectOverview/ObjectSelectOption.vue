<script setup lang="ts">
import { computed } from 'vue'
import SelectOption from '../SelectOption/index.vue'
import ObjectTypeIcon from '../IconValue/ObjectTypeIcon.vue'
import ObjectDataView from './ObjectDataView.vue'
import { useObjectPresentationRegistry } from '../../object-capability/useObjectPresentationRegistry'
import { objectPresentation } from '../../object-capability/presentations'
import type { RelationObjectData } from '../../types/relation'
import type { ObjectPropertyMetadata } from '../../object-capability/types'
const props = defineProps<{ type: string; row: RelationObjectData; display?: { value: unknown; metadata: ObjectPropertyMetadata } }>()
const registry = useObjectPresentationRegistry()
const presentation = computed(() => objectPresentation(props.type, registry.value))
const subtitle = computed(() => presentation.value?.directorySubtitle?.(props.row) || (props.row.name && props.row.name !== props.row.id ? props.row.id : undefined))
const summary = computed(() => presentation.value?.fields.filter(field => field.surface !== 'detail' && field.property && props.row[field.property] != null).flatMap(field => {
  const value = props.row[field.property!]
  const formatted = field.format?.(value)
  return formatted || typeof value !== 'object' ? [{ key: field.key, label: field.label(), text: formatted?.text ?? String(value) }] : []
}) || [])
</script>
<template>
  <SelectOption :label="row.name || row.id" :description="subtitle">
    <template #icon><ObjectTypeIcon :type-id="type" /></template>
    <template #description>
      <span class="object-select-option__summary"><span v-if="subtitle">{{ subtitle }}</span><span v-for="field in summary" :key="field.key">{{ field.label }}: {{ field.text }}</span><ObjectDataView v-if="display" :value="display.value" :metadata="display.metadata.valueType" compact /></span>
    </template>
  </SelectOption>
</template>
<style scoped>
.object-select-option__summary { display: flex; flex-wrap: wrap; gap: 4px 10px; }
</style>
