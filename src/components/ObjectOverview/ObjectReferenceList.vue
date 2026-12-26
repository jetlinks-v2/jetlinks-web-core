<script setup lang="ts">
import { computed, ref } from 'vue'
import { watchDebounced } from '@vueuse/core'
import { useI18n } from 'vue-i18n'
import { useObjectReferenceOptions } from '../../object-capability/useObjectReferenceOptions'
import type { ObjectReference } from '../../object-capability/types'
import ObjectSelectOption from './ObjectSelectOption.vue'
import { objectOverviewMessages } from './messages'

const props = defineProps<{ type: string; selected?: string; label: string }>()
const emit = defineEmits<{ select: [value: ObjectReference] }>()
const { t } = useI18n({ useScope: 'local', messages: objectOverviewMessages })
const keyword = ref('')
const { options, loading, error, hasMore, search, load } = useObjectReferenceOptions(() => ({
  reference: { targetType: props.type }, mode: 'field',
}))
const duplicates = computed(() => {
  const seen = new Set<string>(), repeated = new Set<string>()
  for (const { label } of options.value) {
    if (seen.has(label)) repeated.add(label)
    seen.add(label)
  }
  return repeated
})
watchDebounced(keyword, value => search(value), { debounce: 220 })
</script>

<template>
  <div class="reference-list">
    <a-input v-model:value="keyword" :aria-label="label" :placeholder="label" allow-clear>
      <template #prefix><AIcon type="SearchOutlined" /></template>
    </a-input>
    <div class="reference-list__rows" :aria-busy="loading">
      <button v-for="item in options" :key="item.value" class="reference-list__row" type="button"
        :aria-pressed="item.value === selected" :disabled="item.disabled"
        @click="emit('select', { type, id: item.value, name: item.label })">
        <ObjectSelectOption :type="type" :row="item.row" compact :hide-identifier="!duplicates.has(item.label)" />
        <AIcon v-if="item.value === selected" type="CheckOutlined" />
      </button>
      <a-spin v-if="loading" size="small" />
      <a-button v-else-if="error || hasMore" type="link" size="small" @click="load()">
        {{ t(error ? 'retry' : 'showMore') }}
      </a-button>
      <span v-else-if="!options.length" role="status">{{ t(keyword ? 'noMatches' : 'empty') }}</span>
    </div>
  </div>
</template>

<style scoped>
.reference-list { display: grid; gap: 6px; min-width: 0; }
.reference-list__rows { overflow-y: auto; max-height: min(36vh, 280px); }
.reference-list__row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  width: 100%;
  align-items: center;
  text-align: start;
  gap: 8px;
  padding: 8px;
  font: inherit;
  color: inherit;
  background: transparent;
  border: 0;
  border-radius: var(--ant-border-radius);
  cursor: pointer;
}
.reference-list__row:hover, .reference-list__row:focus-visible { background: var(--jet-theme-primary-soft, var(--ant-color-primary-bg)); }
.reference-list__row[aria-pressed=true] { color: var(--jet-theme-primary); }
</style>
