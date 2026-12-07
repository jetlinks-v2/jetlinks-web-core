<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { watchDebounced } from '@vueuse/core'
import { ref, useId } from 'vue'
import { objectOverviewMessages } from './messages'
import ObjectSelectOption from './ObjectSelectOption.vue'
import { useObjectReferenceOptions } from '../../object-capability/useObjectReferenceOptions'
import type { ObjectReferenceValue, PropertyReferenceMapping } from '../../object-capability/types'
const props = defineProps<{ reference: PropertyReferenceMapping; value?: string | null; disabled?: boolean; required?: boolean; label: string }>()
const emit = defineEmits<{ 'update:value': [value: string | null]; select: [item: ObjectReferenceValue['items'][number] | null]; confirm: []; cancel: [] }>()
const { t } = useI18n({ useScope: 'local', messages: objectOverviewMessages })
const candidates = useObjectReferenceOptions(() => props)
const search = ref('')
const inputId = useId()
watchDebounced(search, value => candidates.search(value), { debounce: 250 })
function select(value: unknown) {
  if (props.disabled) return
  if (value == null) { emit('update:value', null); emit('select', null); emit('confirm') }
  else if (typeof value === 'string' && candidates.options.value.some(option => option.value === value && !option.disabled)) {
    const row = candidates.options.value.find(option => option.value === value)!.row
    emit('update:value', value)
    emit('select', { type: props.reference.targetType, id: value, name: row.name, display: candidates.displays.value.get(value) })
    emit('confirm')
  }
}
function scroll(event: UIEvent) {
  const element = event.target as HTMLElement
  if (element.scrollTop + element.clientHeight >= element.scrollHeight - 1 && !candidates.error.value) void candidates.load()
}
</script>
<template>
  <div class="object-reference-select">
    <label :for="inputId" class="object-reference-select__label">{{ label }}</label>
    <a-select :id="inputId" :value="value ?? undefined" :disabled="disabled" :allow-clear="!required" show-search autofocus :filter-option="false" :options="candidates.options.value" :loading="candidates.loading.value" option-label-prop="label" :default-open="true" @search="search = $event" @change="select" @popup-scroll="scroll">
      <template #option="option"><ObjectSelectOption :type="reference.targetType" :row="option.row" :display="candidates.displays.value.get(option.value)" /></template>
      <template #notFoundContent><span>{{ t(candidates.loading.value ? 'loading' : candidates.error.value ? 'loadFailed' : 'empty') }}</span></template>
    </a-select>
    <a-button v-if="candidates.error.value" type="link" size="small" @click="candidates.load()">{{ t('retry') }}</a-button>
    <a-button type="text" size="small" @click="emit('cancel')">{{ t('cancel') }}</a-button>
  </div>
</template>
<style scoped>
.object-reference-select { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; min-width: 0; }
.object-reference-select__label { position: absolute; width: 1px; height: 1px; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.object-reference-select :deep(.ant-select) { flex: 1; min-width: min(220px, 100%); }
</style>
