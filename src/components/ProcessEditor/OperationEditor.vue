<script setup lang="ts">
import ObjectTargetPicker from './ObjectTargetPicker.vue'
import { computed } from 'vue'
import ObjectInputValue from '../ObjectOverview/ObjectInputValue.vue'
import SelectOption from '../SelectOption/index.vue'
import { useI18n } from 'vue-i18n'
import { acceptsReading } from './catalog'
import type { Operation, Reading } from './sequence'
import type { TriggerObject } from './service'
import { useOperationEditor } from './useOperationEditor'

const props = defineProps<{ initial?: Operation; target?: TriggerObject; reading?: Reading }>()
const emit = defineEmits<{ cancel: []; apply: [operation: Operation] }>()
const { t } = useI18n()
const { target, options, draft, choose, active, valid, fields,
  loading, unavailable, refresh, changeField, setValue, useReading } = useOperationEditor(props)
const actions = computed(() => {
  const names = new Set<string>(), duplicates = new Set<string>()
  for (const { name } of options.value) {
    if (names.has(name)) duplicates.add(name)
    names.add(name)
  }
  return options.value.map((item, value) => ({
    value, label: item.name, description: duplicates.has(item.name) && item.providerName !== item.provider ? item.providerName : undefined,
  }))
})
const selected = computed(() => active.value && fields.value ? options.value.indexOf(active.value) : undefined)
</script>

<template>
  <div class="operation-editor">
    <div class="operation-selection" :class="{ 'is-picking': !target }">
      <ObjectTargetPicker :initial="initial?.target" :target="props.target" @change="target = $event" />
      <div v-if="target" class="operation-choice">
        <span>{{ t('components.ProcessEditor.action') }}</span>
        <a-spin v-if="loading" size="small" />
        <div v-else-if="unavailable" role="alert">
          {{ t(target.related ? 'components.ProcessEditor.relationFailed' : 'components.ProcessEditor.loadFailed') }}
          <a-button type="link" size="small" @click="refresh">{{ t('components.ProcessEditor.retry') }}</a-button>
        </div>
        <span v-else-if="!options.length" class="operation-hint">{{ t('components.ProcessEditor.empty') }}</span>
        <a-select v-else :value="selected" :options="actions" show-search option-filter-prop="label"
          :aria-label="t('components.ProcessEditor.action')" :placeholder="t('components.ProcessEditor.choose')"
          @change="choose(options[$event])">
          <template #option="item"><SelectOption :label="item.label" :description="item.description" /></template>
        </a-select>
      </div>
    </div>
    <div v-if="draft && active && fields?.length" class="operation-inputs">
      <div v-for="(field, index) in fields" :key="field.key" class="operation-input">
        <a-select v-if="field.nested" :value="field.input?.id" show-search option-filter-prop="name"
          :options="field.choices" :field-names="{ value: 'id', label: 'name' }"
          @change="changeField(index, $event)">
          <template #option="item"><SelectOption :label="item.name" /></template>
        </a-select>
        <span v-else>{{ field.input?.name }}</span>
        <template v-if="field.input && draft.args[index]">
          <a-button v-if="draft.args[index].reading" type="link" @click="setValue(draft.args[index], undefined)">
            {{ t('components.ProcessEditor.fixed') }}
          </a-button>
          <a-button v-else-if="reading && acceptsReading(field.input, reading)" type="link" @click="useReading(draft.args[index])">
            {{ t('components.ProcessEditor.use', { name: reading.name }) }}
          </a-button>
          <div class="operation-value">
            <a-tag v-if="draft.args[index].reading" color="blue">{{ t('components.ProcessEditor.current', { name: draft.args[index].reading?.name }) }}</a-tag>
            <ObjectInputValue v-else :key="field.input.id" :field="field.input" :model-value="draft.args[index].value"
              @update:model-value="setValue(draft!.args[index], $event)" />
          </div>
        </template>
      </div>
    </div>
    <span v-if="target && !loading && options.length && draft && !valid && initial" role="alert" class="operation-hint">
      {{ t('components.ProcessEditor.check') }}
    </span>
    <footer>
      <a-button @click="emit('cancel')">{{ t('components.ProcessEditor.cancel') }}</a-button>
      <a-button type="primary" :disabled="!valid" @click="valid && draft && emit('apply', draft)">
        {{ t('components.ProcessEditor.apply') }}
      </a-button>
    </footer>
  </div>
</template>

<style scoped>
.operation-editor { flex: 1; min-width: 0; display: grid; gap: 12px; container-type: inline-size; }
.operation-selection { display: grid; gap: 12px; grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; }
.operation-selection.is-picking { grid-template-columns: minmax(0, 1fr); }
.operation-choice, .operation-inputs { display: grid; gap: 6px; min-width: 0; grid-template-columns: minmax(0, 1fr); }
.operation-choice > span:first-child { line-height: 24px; }
.operation-choice :deep(.ant-select-selector) { min-height: 36px; align-items: center; }
.operation-editor footer { display: flex; justify-content: flex-end; gap: 8px; }
.operation-hint { color: var(--jet-theme-text-secondary, var(--ant-color-text-secondary)); font-size: 13px; }
.operation-input { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 6px; }
.operation-value { grid-column: 1 / -1; }
.operation-value :deep(.ant-input-number), .operation-editor :deep(.ant-select) { width: 100%; }
@container (max-width: 420px) {
  .operation-selection { grid-template-columns: minmax(0, 1fr); }
  .operation-input { display: flex; flex-wrap: wrap; justify-content: space-between; }
  .operation-value { width: 100%; }
}
</style>
