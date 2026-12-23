<script setup lang="ts">
import { InlineEditSurface, useEditorDismiss } from '../InlineEditSurface'
import OperationSentence from './OperationSentence.vue'
import type { UnitLabel, Word } from './sentence'
import ObjectTargetPicker from './ObjectTargetPicker.vue'
import { computed, ref, watch } from 'vue'
import ObjectInputValue from '../ObjectOverview/ObjectInputValue.vue'
import SelectOption from '../SelectOption/index.vue'
import { useI18n } from 'vue-i18n'
import { acceptsReading } from './catalog'
import { SUBJECT, type Operation, type Reading } from './sequence'
import type { TriggerObject } from './service'
import { useOperationEditor } from './useOperationEditor'

const props = defineProps<{ unitLabel?: UnitLabel; initial?: Operation; word: Word; target?: TriggerObject; reading?: Reading }>()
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

const words = ref<HTMLElement>()
const panel = ref<HTMLElement>()
// A host save must still see the pending edit. Only an explicit cancel or Escape discards it.
useEditorDismiss({
  active: computed(() => !!panel.value), panel, anchor: () => words.value,
  dismiss: escape => { if (escape) emit('cancel') },
})
const anchor = () => words.value?.querySelector<HTMLElement>('button[aria-expanded="true"]') || undefined
const focus = ref<Word>(props.word)
const index = computed(() => typeof focus.value === 'number' ? focus.value : -1)
const field = computed(() => fields.value?.[index.value])
const arg = computed(() => draft.value?.args[index.value])
const sentence = computed<Operation>(() => draft.value || {
  target: target.value || { type: '', id: '' },
  name: t('components.ProcessEditor.choose'), capability: '', provider: '', args: [],
})
function selectAction(value: number) {
  choose(options.value[value])
  if (draft.value?.args.length) focus.value = 0
}
watch(target, (next, old) => {
  if (next && next !== old && (old || !props.target || next.id !== SUBJECT)) focus.value = 'action'
})
</script>

<template>
  <InlineEditSurface :key="focus" open :label="t('components.ProcessEditor.edit')" :options="{ placement: 'popover', anchor }">
    <template #display>
      <span ref="words" class="operation-words">
        <OperationSentence :unit-label="unitLabel" :step="sentence" :focus="focus" @edit="focus = target ? $event : 'target'" />
      </span>
    </template>
    <div ref="panel" class="operation-panel">
      <ObjectTargetPicker v-if="focus === 'target'" :initial="target" :target="props.target" @change="target = $event" />
      <a-spin v-else-if="loading" size="small" />
      <div v-else-if="unavailable" role="alert">
        {{ t(target?.related ? 'components.ProcessEditor.relationFailed' : 'components.ProcessEditor.loadFailed') }}
        <a-button type="link" size="small" @click="refresh">{{ t('components.ProcessEditor.retry') }}</a-button>
      </div>
      <span v-else-if="!options.length">{{ t('components.ProcessEditor.empty') }}</span>
      <a-select v-else-if="focus === 'action' || !field || !arg" :value="selected" :options="actions"
        show-search option-filter-prop="label" :aria-label="t('components.ProcessEditor.action')"
        :placeholder="t('components.ProcessEditor.choose')" @change="selectAction">
        <template #option="item"><SelectOption :label="item.label" :description="item.description" /></template>
      </a-select>
      <template v-else>
        <a-select v-if="field.nested" :value="field.input?.id" show-search option-filter-prop="name"
          :options="field.choices" :field-names="{ value: 'id', label: 'name' }"
          @change="changeField(index, $event)">
          <template #option="item"><SelectOption :label="item.name" /></template>
        </a-select>
        <template v-if="field.input">
          <ObjectInputValue v-if="!arg.reading" :key="index + ':' + field.input.id" :field="field.input" :model-value="arg.value"
            @update:model-value="setValue(arg!, $event)" />
          <a-button v-if="arg.reading" type="link" size="small" @click="setValue(arg, undefined)">
            {{ t('components.ProcessEditor.fixed') }}
          </a-button>
          <a-button v-else-if="reading && acceptsReading(field.input, reading)" type="link" size="small" @click="useReading(arg)">
            {{ t('components.ProcessEditor.use', { name: reading.name }) }}
          </a-button>
        </template>
      </template>
      <span v-if="target && !loading && options.length && draft && !fields" role="alert">{{ t('components.ProcessEditor.check') }}</span>
      <footer>
        <a-button size="small" @click="emit('cancel')">{{ t('components.ProcessEditor.cancel') }}</a-button>
        <a-button type="primary" size="small" :disabled="!valid" @click="valid && draft && emit('apply', draft)">
          {{ t('components.ProcessEditor.apply') }}
        </a-button>
      </footer>
    </div>
  </InlineEditSurface>
</template>

<style scoped>
.operation-words { min-width: 0; overflow-wrap: anywhere; }
.operation-panel { background: var(--ant-color-bg-elevated, #fff); width: min(340px, calc(100vw - 36px)); max-width: 100%; display: grid; gap: 10px; grid-template-columns: minmax(0, 1fr); padding: 12px; line-height: 1.5; overflow: auto; }
.operation-panel footer { display: flex; justify-content: flex-end; gap: 8px; }
.operation-panel > .ant-btn { justify-self: start; padding: 0; }
.operation-panel :deep(.ant-input-number), .operation-panel :deep(.ant-select) { width: 100%; }
</style>
