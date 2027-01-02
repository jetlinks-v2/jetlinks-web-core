<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { SelectedEventFields } from '../../object-capability/eventFieldMapping'

defineProps<{ label: string; fields: SelectedEventFields; readonly?: boolean; disabled?: boolean; incomplete?: boolean }>()
const emit = defineEmits<{ change: [id: string, value: unknown]; picking: [open: boolean] }>()
const { t: translate } = useI18n()
const t = (key: string) => translate('components.ObjectModelMapping.' + key)
</script>

<template>
  <div class="mapping-fields">
    <div v-for="field in fields" :key="field.id" class="mapping-field-row">
      <span><span v-if="field.required && !readonly" class="required">*</span>{{ field.label }}</span>
      <span v-if="readonly || !field.options.length" class="mapping-context">
        {{ field.selected || t(field.value ? 'fieldMissing' : 'skipField') }}
      </span>
      <a-select v-else show-search option-filter-prop="label" :allow-clear="!field.required"
        :aria-label="label + ' · ' + field.label" :disabled="disabled"
        :value="field.selected ? field.value : undefined" :options="field.options"
        :placeholder="t(field.value ? 'fieldMissing' : field.required ? 'chooseField' : 'optionalField')"
        @dropdown-visible-change="emit('picking', $event)" @keydown.esc.stop
        @change="emit('change', field.id, $event)" />
    </div>
    <div v-if="incomplete" class="mapping-context" role="status">{{ t('completeFields') }}</div>
  </div>
</template>

<style scoped>
.mapping-fields { grid-column: 1 / -1; display: grid; gap: var(--space-2); font-size: var(--fs-13); overflow-wrap: anywhere; }
.mapping-field-row {
  display: grid;
  grid-template-columns: 29% minmax(0, 1fr);
  gap: var(--space-3);
  align-items: center;
}
.mapping-field-row > span:first-child { padding-inline-start: var(--space-4); }
.mapping-field-row > .ant-select { min-width: 0; }
.mapping-context { color: var(--text-color-secondary); }
.required { color: var(--ant-color-error); margin-inline-end: var(--space-1); }
@media (max-width: 740px) {
  .mapping-field-row { grid-template-columns: minmax(0, 1fr); gap: var(--space-1); }
  .mapping-field-row > span:first-child { padding-inline-start: 0; }
}
</style>
