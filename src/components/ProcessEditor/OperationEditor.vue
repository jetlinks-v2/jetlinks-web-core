<script setup lang="ts">
import { InlineEditSurface, useEditorDismiss } from '../InlineEditSurface'
import OperationSentence from './OperationSentence.vue'
import { actionPresentation, type UnitLabel, type Word } from './sentence'
import { useObjectPresentationRegistry } from '../../object-capability/useObjectPresentationRegistry'
import ObjectTargetPicker from './ObjectTargetPicker.vue'
import { computed, ref, watch, watchEffect } from 'vue'
import ObjectReferenceSelect from '../ObjectOverview/ObjectReferenceSelect.vue'
import ObjectInputValue from '../ObjectOverview/ObjectInputValue.vue'
import SelectOption from '../SelectOption/index.vue'
import { useI18n } from 'vue-i18n'
import { acceptsReading } from './catalog'
import { SUBJECT, type Operation, type Reading } from './sequence'
import { localizedOperation, type TriggerObject } from './service'
import type { StepDraft } from './useProcessEditor'
import { useOperationEditor } from './useOperationEditor'

const props = defineProps<{ incomplete?: boolean; unitLabel?: UnitLabel; initial?: Operation; word: Word; target?: TriggerObject; reading?: Reading }>()
const emit = defineEmits<{ cancel: []; apply: [operation: Operation]; draft: [value: StepDraft] }>()
const { t, locale } = useI18n()
const { target, options, draft, operation, choose, active, optional, addField, dirty, valid, invalid, fields,
  loading, unavailable, refresh, changeField, setValue, useReading } = useOperationEditor(props, () => locale.value)
watchEffect(() => emit('draft', { dirty: dirty.value, operation: valid.value ? operation.value : undefined }))
const registry = useObjectPresentationRegistry()
const actions = computed(() => {
  const names = new Set<string>(), duplicates = new Set<string>()
  const labels = options.value.map(item => {
    const label = (target.value && actionPresentation(target.value, item, registry.value)?.label?.()) || item.name
    if (names.has(label)) duplicates.add(label)
    names.add(label)
    return label
  })
  return options.value.map((item, value) => ({
    value, label: labels[value], description: duplicates.has(labels[value]) && item.providerName !== item.provider ? item.providerName : undefined,
  }))
})
const selected = computed(() => active.value && fields.value ? options.value.indexOf(active.value) : undefined)

const panel = ref<HTMLElement>()
function finish() {
  if (valid.value && operation.value) emit('apply', operation.value)
  else if (next.value !== undefined) focus.value = next.value
}
useEditorDismiss({
  active: computed(() => !!panel.value), panel, anchor: () => panel.value,
  dismiss(escape) {
    if (escape || !dirty.value) emit('cancel')
    else if (valid.value) finish()
  },
})
const focus = ref<Word | undefined>(props.word)
const fieldIndex = computed(() => {
  const part = focus.value
  return typeof part === 'string' && part.startsWith('field:') ? Number(part.split(':')[1]) : undefined
})
const index = computed(() => typeof focus.value === 'number' ? focus.value : fieldIndex.value ?? -1)
const field = computed(() => fields.value?.[index.value])
const arg = computed(() => draft.value?.args[index.value])
const sentence = computed<Operation>(() => draft.value ? localizedOperation(draft.value, active.value) : {
  target: target.value || { type: '', id: '' },
  name: t('components.ProcessEditor.choose'), capability: '', provider: '', args: [],
})
const missingIndex = computed(() => invalid.value !== undefined && invalid.value >= 0 ? invalid.value : undefined)
// 再次点击唯一动作时，直接编辑它的可选成员或值，不展开只有当前动作的菜单。
const firstInput = computed<Word | undefined>(() => {
  const inputs = fields.value
  if (!inputs) return
  const i = missingIndex.value ?? (inputs.length === 1 && inputs[0].nested ? 0 : undefined)
  if (i !== undefined) return inputs[i].choices.length > 1 ? `field:${i}` : i
})
function selectAction(value: unknown) {
  if (typeof value !== 'number' || !options.value[value]) return
  choose(options.value[value])
  focus.value = firstInput.value
}
function selectField(id: unknown) {
  if (typeof id !== 'string') return
  if (id !== field.value?.input?.id) changeField(index.value, id)
  focus.value = index.value
}
function removeField() {
  draft.value?.args.splice(index.value, 1)
  focus.value = missingIndex.value
}
const missing = computed(() => fields.value && missingIndex.value !== undefined ? draft.value?.args[missingIndex.value] : undefined)
const next = computed(() => {
  if (!target.value || loading.value || unavailable.value || !options.value.length) return
  if (!active.value || !fields.value) return focus.value !== 'action' ? 'action' : undefined
  if (missing.value && invalid.value !== focus.value) return invalid.value
})
const nextTitle = computed(() => next.value === 'action' ? t('components.ProcessEditor.chooseAction')
  : t('components.ProcessEditor.enter', { name: missing.value?.name }))
watch(() => props.incomplete, attempted => {
  if (attempted && next.value !== undefined) focus.value = next.value
})
const changedUnit = computed(() => !arg.value?.reading && arg.value?.unit && field.value?.input
  && arg.value.unit !== field.value.input.valueType.unit)
const limits = computed(() => {
  const spec = field.value?.input?.valueType
  if (spec && spec.min != null && spec.max != null && typeof arg.value?.value === 'number'
    && (arg.value.value < Number(spec.min) || arg.value.value > Number(spec.max))) return spec
})
const unit = computed(() => {
  const id = field.value?.input?.valueType.unit
  return id && (props.unitLabel?.(id) || id)
})
function onEnter(event: KeyboardEvent) {
  if (!event.isComposing && !event.defaultPrevented && !(event.target as HTMLElement).closest('[role=combobox]')) {
    event.preventDefault()
    finish()
  }
}
// 异步目录和当前词组都可能替换输入，聚焦实际控件，不抢先聚焦取消按钮。
watch([focus, loading, panel, () => !!arg.value?.reading], ([part, busy, root]) => {
  if (busy || !root || part === 'target') return
  // 起点没有动作时仍可沿关系查找，不把只读起点当作配置错误。
  if (part === 'action' && target.value && !target.value.related && !unavailable.value && !options.value.length) focus.value = 'target'
  else if (part === 'action' && options.value.length === 1 && firstInput.value !== undefined) focus.value = firstInput.value
  else if (fieldIndex.value !== undefined && field.value?.input && field.value.choices.length === 1) focus.value = index.value
  else if (typeof part === 'number' && field.value?.nested && !field.value.input) focus.value = `field:${part}`
  else root.querySelector<HTMLElement>('input:not([disabled]),textarea:not([disabled]),.reading-toggle,[role=alert] button')?.focus({ preventScroll: true })
}, { flush: 'post' })
watch(target, (next, old) => {
  if (next && next !== old && (old || !props.target || next.id !== SUBJECT)) focus.value = 'action'
})
</script>

<template>
  <InlineEditSurface :label="t('components.ProcessEditor.edit')">
    <div ref="panel" class="operation-words">
      <div class="operation-clause">
        <OperationSentence :subject-name="props.target?.name" :unit-label="unitLabel" :step="sentence"
          :focus="focus" @edit="focus = target ? $event : 'target'">
          <template #editor="{ text }">
            <ObjectTargetPicker v-if="focus === 'target'" inline :initial="target" :target="props.target"
              :exclude-selected="!loading && !unavailable && !options.length" @change="target = $event" />
            <a-spin v-else-if="loading" size="small" />
            <span v-else-if="unavailable || !options.length">{{ text }}</span>
            <a-select v-else-if="focus === 'action'" class="operation-select" :bordered="false" :default-open="true"
              :value="selected" :options="actions" show-search option-filter-prop="label"
              :aria-label="t('components.ProcessEditor.action')" :placeholder="t('components.ProcessEditor.choose')" @change="selectAction">
              <template #option="item"><SelectOption :label="item.label" :description="item.description" /></template>
            </a-select>
            <template v-else-if="field && arg">
              <a-select v-if="fieldIndex !== undefined" class="operation-select" :bordered="false" :value="field.input?.id"
                :aria-label="text" :default-open="true" show-search option-filter-prop="name"
                :options="field.choices" :field-names="{ value: 'id', label: 'name' }" @select="selectField">
                <template #option="item"><SelectOption :label="item.name" /></template>
              </a-select>
              <template v-else-if="field.input">
                <ObjectReferenceSelect v-if="field.input.expands?.reference" :key="index" mode="field" class="argument-reference"
                  :reference="field.input.expands.reference" :current="field.current" :value="typeof arg.value === 'string' ? arg.value : undefined"
                  :value-label="arg.valueLabel" :label="arg.name" :placeholder="t('components.ProcessEditor.selectReference')"
                  :required="field.required" @select="setValue(arg!, $event?.id, $event?.name)" />
                <span v-else-if="!arg.reading" class="operation-value" :class="{ numeric: typeof arg.value === 'number' || unit }"
                  @keydown.enter="onEnter">
                  <ObjectInputValue preserve-number :key="index + ':' + field.input.id" :field="field.input" :model-value="changedUnit ? undefined : arg.value"
                    @update:model-value="setValue(arg!, $event)" />
                  <span v-if="unit">{{ unit }}</span>
                </span>
                <span v-else>{{ text }}</span>
                <a-button v-if="!field.required && !field.input.expands?.reference" type="text" size="small"
                  :aria-label="t('components.ProcessEditor.omit', { name: arg.name })" @click="removeField"><AIcon type="MinusCircleOutlined" /></a-button>
                <a-button v-if="arg.reading" class="reading-toggle" type="link" size="small" @click="setValue(arg, undefined)">
                  {{ t('components.ProcessEditor.fixed') }}
                </a-button>
                <a-button v-else-if="reading && acceptsReading(field.input, reading)" class="reading-toggle"
                  type="link" size="small" @click="useReading(arg)">
                  {{ t('components.ProcessEditor.use', { name: reading.name }) }}
                </a-button>
              </template>
              <span v-else>{{ text }}</span>
            </template>
            <span v-else>{{ text }}</span>
          </template>
        </OperationSentence>
        <template v-if="fields && focus !== 'target'">
          <a-button v-for="item in optional" :key="item.key" class="reading-toggle" type="link" size="small"
            @click="addField(item); focus = draft!.args.length - 1">
            <AIcon type="PlusOutlined" />{{ item.choices[0].name }}
          </a-button>
          <div v-if="active?.omitsArrays" class="parameter-note">{{ t('components.ProcessEditor.noArray') }}</div>
        </template>
      </div>
      <span class="operation-controls">
        <a-button v-if="next !== undefined" type="link" size="small" :title="nextTitle" :aria-label="nextTitle" @click="finish">
          <AIcon type="ArrowRightOutlined" />
        </a-button>
        <a-button v-else-if="valid && dirty" type="link" size="small" :title="t('components.ProcessEditor.apply')"
          :aria-label="t('components.ProcessEditor.apply')" @click="finish"><AIcon type="CheckOutlined" /></a-button>
        <a-button type="text" size="small" :title="t('components.ProcessEditor.cancel')"
          :aria-label="t('components.ProcessEditor.cancel')" @click="emit('cancel')"><AIcon type="CloseOutlined" /></a-button>
      </span>
      <div v-if="target && !loading && unavailable" role="alert">
        {{ t(target.related ? 'components.ProcessEditor.relationFailed' : 'components.ProcessEditor.loadFailed') }}
        <a-button type="link" size="small" @click="refresh">{{ t('components.ProcessEditor.retry') }}</a-button>
      </div>
      <div v-else-if="focus !== 'target' && target && !loading && !options.length" role="alert">{{ t('components.ProcessEditor.empty') }}</div>
      <div v-else-if="focus !== 'target' && target && !loading && draft && !fields" role="alert">{{ t('components.ProcessEditor.check') }}</div>
      <div v-else-if="changedUnit" role="alert">{{ t('components.ProcessEditor.changedUnit') }}</div>
      <div v-else-if="missing && focus === invalid && (incomplete || missing.reading || missing.value != null)" role="alert">
        {{ limits ? t('components.ProcessEditor.range', { min: limits.min, max: limits.max })
          : t('components.ProcessEditor.complete', { name: field?.input?.name || missing.name }) }}
      </div>
    </div>
  </InlineEditSurface>
</template>

<style scoped src="./step-editor.css"></style>
<style scoped>
.argument-reference { width: 180px; max-width: 100%; }
.argument-reference :deep(.ant-select) { min-width: 0; }
.parameter-note { color: var(--jet-theme-text-secondary, var(--ant-color-text-secondary)); font-size: 13px; }
.reading-toggle { padding-inline: 4px; max-width: 100%; height: auto; white-space: normal; overflow-wrap: anywhere; }
</style>
