<script lang="ts">
export type ConditionWord = 'target' | 'property' | 'operator' | 'value' | 'stable' | 'timeout' | 'age'
</script>

<script setup lang="ts">
import { computed, ref, shallowRef, watch, watchEffect } from 'vue'
import { I18nT, useI18n } from 'vue-i18n'
import { isEqual } from 'lodash-es'
import { useEditorDismiss } from '../InlineEditSurface'
import ObjectInputValue from '../ObjectOverview/ObjectInputValue.vue'
import ObjectTargetPicker from './ObjectTargetPicker.vue'
import ProcessPhrase from './ProcessPhrase.vue'
import { targetText, type UnitLabel } from './sentence'
import { scalarInput, scalarLabel } from './catalog'
import { observation, matchesCondition, targetReader, type ConditionField, type TriggerObject } from './service'
import { operators, scalar, targetSpec, validDuration, validTiming, type Control, type OperationTarget } from './sequence'
import type { StepDraft } from './useProcessEditor'

const props = defineProps<{
  initial?: Control; wait: boolean; previous?: boolean; word?: ConditionWord; disabled?: boolean
  target?: TriggerObject; unitLabel?: UnitLabel; incomplete?: boolean
}>()
const emit = defineEmits<{ edit: [word: ConditionWord]; cancel: []; apply: [step: Control]; draft: [draft: StepDraft] }>()
const { t, locale } = useI18n()
const label = (key: string) => t('components.ProcessEditor.' + key)
const initial = props.initial
const editing = props.word !== undefined
const focus = ref(props.word)
const panel = ref<HTMLElement>()
const target = shallowRef<OperationTarget>()
// 打开选择器时会暂时清空目标。只有选定不同来源后才清空比较值。
let binding = initial && { target: targetSpec(initial.target), provider: initial.provider, property: initial.property,
  type: initial.type, unit: initial.unit }
const fields = shallowRef<ConditionField[]>([])
const selected = shallowRef<ConditionField>()
const operator = ref('eq')
const value = ref<unknown>()
const fresh = ref(false)
const seconds = ref({ age: 60, stable: 0, timeout: 300 })
watch(() => props.initial, step => {
  if (!step) return
  target.value = step.target
  value.value = step.value
  operator.value = step.operator
  seconds.value.age = step.maxAgeMillis / 1000
  if (step.kind === 'wait') {
    fresh.value = !!step.fresh
    seconds.value.stable = step.stableMillis / 1000
    seconds.value.timeout = step.timeoutMillis / 1000
  }
}, { immediate: true })
const durations = computed(() => props.wait ? ['stable', 'timeout', 'age'] as const : ['age'] as const)
const loading = ref(false), failed = ref(false), retry = ref(0)
const source = computed(() => selected.value && observation(selected.value))
const field = computed(() => selected.value?.metadata)
const choices = computed(() => fields.value.map((item, index) => ({
  value: index, label: item.providerName && fields.value.some(other => other !== item && other.label === item.label)
    ? item.label + ' (' + item.providerName + ')' : item.label,
})))
const comparisons = computed(() => operators(selected.value?.valueType || initial?.type || 'string')
  .map(key => ({ value: key, label: label(key) })))
function edit(part: ConditionWord) {
  if (editing) focus.value = part
  else emit('edit', part)
}
function select(index: unknown) {
  if (typeof index !== 'number' || !fields.value[index]) return
  const next = fields.value[index]
  if (next !== selected.value) {
    selected.value = next
    binding = { target: next.object, provider: next.memberProvider, property: next.property, type: next.valueType, unit: next.unit }
    value.value = undefined
    if (!operators(next.valueType).includes(operator.value)) operator.value = 'eq'
  }
  focus.value = 'operator'
}

if (editing) watch([target, () => props.target, retry, locale], async ([next, current], _, onCleanup) => {
  fields.value = []
  selected.value = undefined
  failed.value = loading.value = false
  if (!next) return
  const request = new AbortController()
  onCleanup(() => request.abort())
  loading.value = true
  try {
    const options = await targetReader(current, request.signal).conditions(next)
    if (request.signal.aborted) return
    fields.value = options
    const last = binding
    if (last && isEqual(last.target, targetSpec(next))) {
      selected.value = options.find(item => item.property === last.property && item.memberProvider === last.provider
        && item.valueType === last.type && (item.unit || '') === (last.unit || ''))
    }
    if (!selected.value) {
      value.value = undefined
      if (!next.related && !options.length) focus.value = 'target'
      else if (focus.value !== 'target') focus.value = 'property'
    }
  } catch { if (!request.signal.aborted) failed.value = true }
  finally { if (!request.signal.aborted) loading.value = false }
}, { immediate: true })

function pick(next?: OperationTarget) {
  if (isEqual(next, target.value)) return
  target.value = next
  if (!next) return
  focus.value = 'property'
}
const unit = computed(() => editing ? selected.value?.unit : props.initial?.unit)
const display = computed(() => {
  const text = editing && field.value ? scalarLabel(field.value.valueType, value.value) : props.initial?.valueLabel
  const formatted = text || (typeof value.value === 'boolean' ? label(String(value.value)) : String(value.value))
  return value.value == null ? label('fill') : formatted + (unit.value ? ' ' + (props.unitLabel?.(unit.value) || unit.value) : '')
})
const millis = (key: keyof typeof seconds.value) => seconds.value[key] == null ? NaN : Math.round(seconds.value[key] * 1000)
function duration(key: keyof typeof seconds.value) {
  const amount = seconds.value[key]
  if (amount == null) return '…'
  if (amount && !(amount % 3600)) return amount / 3600 + label('hours')
  if (amount && !(amount % 60)) return amount / 60 + label('minutes')
  return amount + label('seconds')
}
const lostSubscription = computed(() => props.wait && fresh.value && (!props.previous || !source.value?.live))
const timing = computed(() => validDuration(millis('age')) && (!props.wait || validTiming(millis('stable'), millis('timeout'))))
const draft = computed<Control | undefined>(() => {
  const item = selected.value
  if (!timing.value || lostSubscription.value || !target.value || !item || !field.value || !scalar(value.value)) return
  const valueLabel = scalarLabel(field.value.valueType, value.value)
  const updates = source.value?.updates
  const test = { target: target.value, property: item.property, provider: item.memberProvider, name: item.label,
    type: item.valueType, operator: operator.value, value: value.value, maxAgeMillis: millis('age'),
    ...(valueLabel && { valueLabel }), ...(unit.value && { unit: unit.value }), ...(updates && { updates }) }
  const step: Control = props.wait
    ? { ...test, kind: 'wait', stableMillis: millis('stable'), timeoutMillis: millis('timeout'), ...(fresh.value && { fresh: true }) }
    : { ...test, kind: 'branch', whenTrue: initial?.kind === 'branch' ? initial.whenTrue : [], whenFalse: initial?.kind === 'branch' ? initial.whenFalse : [] }
  return matchesCondition(step, [item]) ? step : undefined
})

function finish() {
  if (draft.value) emit('apply', draft.value)
}
if (editing) {
  watchEffect(() => emit('draft', {
    dirty: initial ? !loading.value && !isEqual(draft.value, initial) : !!target.value, operation: draft.value,
  }))
  useEditorDismiss({ active: computed(() => !!panel.value), panel, anchor: () => panel.value,
    dismiss(escape) { if (escape) emit('cancel'); else finish() } })
  watch([focus, loading, panel], ([part, busy, root]) => {
    if (part !== 'target' && !busy) root?.querySelector<HTMLElement>('input:not([disabled]),textarea')?.focus({ preventScroll: true })
  }, { flush: 'post' })
}
</script>

<template>
  <div ref="panel" class="condition" :class="{ 'operation-words': editing }">
    <div>
      <strong>{{ label(props.wait ? 'until' : 'branch') }}</strong>
      <ObjectTargetPicker v-if="focus === 'target'" purpose="reading" inline :initial="target" :target="props.target"
        :exclude-selected="!loading && !failed && !fields.length" @change="pick" />
      <ProcessPhrase v-else :text="targetText(target, t, props.target?.name)" :disabled="disabled && !editing" @edit="edit('target')" />
      <template v-if="target">
        <a-spin v-if="loading" size="small" />
        <span v-else-if="failed" role="alert">{{ label('loadFailed') }}<a-button type="link" size="small" @click="retry++">{{ label('retry') }}</a-button></span>
        <span v-else-if="editing && !fields.length && focus !== 'target'" role="alert">{{ label('noFields') }}</span>
        <template v-else-if="!editing || fields.length">
          {{ label('possessive') }}
          <a-select v-if="focus === 'property'" class="operation-select" :bordered="false" show-search option-filter-prop="label"
            :aria-label="label('chooseField')" :placeholder="label('chooseField')" :options="choices" :default-open="true"
            :value="selected ? fields.indexOf(selected) : undefined" @select="select" />
          <ProcessPhrase v-else :text="selected?.label || props.initial?.name || label('chooseField')" :disabled="disabled && !editing" @edit="edit('property')" />
          <I18nT v-if="!editing || selected" keypath="components.ProcessEditor.comparison" tag="span" class="comparison" scope="global">
            <template #operator>
              <a-select v-if="focus === 'operator'" class="operation-select" :bordered="false" :default-open="true"
                :options="comparisons" :value="operator" :aria-label="label('compare')" @select="operator = $event; focus = 'value'" />
              <ProcessPhrase v-else :text="label(operator)" :disabled="disabled && !editing" @edit="edit('operator')" />
            </template>
            <template #value>
              <span v-if="focus === 'value' && field" class="operation-value" @keydown.enter="!$event.isComposing && finish()">
                <ObjectInputValue preserve-number :field="field" :model-value="value" @update:model-value="value = scalarInput(field!.valueType.type, $event)" />
                <span v-if="unit">{{ unitLabel?.(unit) || unit }}</span>
              </span>
              <ProcessPhrase v-else :text="display" :disabled="disabled && !editing" @edit="edit('value')" />
            </template>
          </I18nT>
        </template>
      </template>
      <div v-if="!editing || selected" class="timing">
        <template v-for="key in durations" :key="key">
          <span v-if="editing || (key === 'age' ? seconds.age !== 60 : key !== 'stable' || seconds.stable)" class="duration">
            {{ label(key) }}
            <a-input-number v-if="focus === key" v-model:value="seconds[key]" :precision="3" :min="key === 'stable' ? 0 : 0.001"
              :aria-label="label(key)" :controls="false" @press-enter="finish" />
            <template v-if="focus === key">{{ label('seconds') }}</template>
            <ProcessPhrase v-else :text="duration(key)" :disabled="disabled && !editing" @edit="edit(key)" />
          </span>
        </template>
        <span>{{ label(props.wait ? 'onTimeout' : 'noReading') }}</span>
        <a-checkbox v-if="editing && props.wait && ((previous && source?.live) || fresh)" v-model:checked="fresh">{{ label('fresh') }}</a-checkbox>
        <span v-else-if="props.wait && fresh">{{ label('fresh') }}</span>
      </div>
    </div>
    <span v-if="editing" class="operation-controls">
      <a-button v-if="draft" type="link" size="small" :aria-label="label('apply')" :title="label('apply')" @click="finish"><AIcon type="CheckOutlined" /></a-button>
      <a-button type="text" size="small" :aria-label="label('cancel')" :title="label('cancel')" @click="emit('cancel')"><AIcon type="CloseOutlined" /></a-button>
    </span>
    <div v-if="editing && !timing" role="alert">{{ label('badTiming') }}</div>
    <div v-else-if="editing && selected && lostSubscription" role="alert">{{ label('needsUpdates') }}</div>
    <div v-else-if="editing && !draft && !loading && (incomplete || selected && value != null)" role="alert">{{ label('checkCondition') }}</div>
  </div>
</template>

<style scoped src="./step-editor.css"></style>
<style scoped>
.condition { min-width: 0; }
.condition strong { margin-inline-end: 5px; font-weight: 500; }
.comparison { display: inline-flex; align-items: center; flex-wrap: wrap; max-width: 100%; vertical-align: middle; }
.timing { display: flex; align-items: center; flex-wrap: wrap; gap: 0 10px; font-size: 14px; color: var(--jet-theme-text-secondary, var(--ant-color-text-secondary)); }
.duration { display: inline-flex; align-items: center; gap: 2px; }
.duration .ant-input-number { width: 88px; font: inherit; }
</style>
