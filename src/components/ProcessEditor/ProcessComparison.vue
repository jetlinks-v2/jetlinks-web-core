<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { I18nT, useI18n } from 'vue-i18n'
import type { ObjectPropertyMetadata } from '../../object-capability/types'
import ProcessPhrase from './ProcessPhrase.vue'
import StepValue from './StepValue.vue'
import { scalarInput } from './catalog'

const props = defineProps<{
  active?: string
  operator: string
  choices: { value: string; label: string }[]
  field?: ObjectPropertyMetadata
  value?: unknown
  text: string
  unit?: string
  numeric?: boolean
  disabled?: boolean
  incomplete?: boolean
}>()
const emit = defineEmits<{
  edit: [part: 'operator' | 'value']
  select: [operator: string]
  change: [value: unknown]
  enter: []
  dismiss: []
}>()
const { t } = useI18n()
const trigger = ref<InstanceType<typeof ProcessPhrase>>()
const operatorInput = ref<{ focus(): void }>()
watch(operatorInput, input => input?.focus(), { flush: 'post' })
const operatorText = computed(() => props.choices.find(item => item.value === props.operator)?.label
  || t('components.ProcessEditor.' + props.operator))
function closeOperator(value?: string) {
  if (value) emit('select', value)
  else emit('dismiss')
  void nextTick(() => {
    if (!props.active) trigger.value?.$el.querySelector('button')?.focus({ preventScroll: true })
  })
}
function change(value: unknown) {
  if (props.field) emit('change', scalarInput(props.field.valueType.type, value))
}
</script>

<template>
  <I18nT keypath="components.ProcessEditor.comparison" tag="span" class="comparison" scope="global">
    <template #operator>
      <a-select v-if="active === 'operator' && choices.length" ref="operatorInput" class="operation-select"
        :aria-label="t('components.ProcessEditor.compare')" :value="operator" :options="choices"
        :bordered="false" :show-arrow="false" autofocus :default-open="true" :dropdown-match-select-width="false"
        @keydown.esc.stop.prevent="closeOperator()" @select="closeOperator(String($event))" />
      <ProcessPhrase v-else ref="trigger" :text="operatorText" :disabled="disabled" @edit="emit('edit', 'operator')" />
    </template>
    <template #value>
      <a-popover :open="!!$slots.valueMenu && (active === 'value' || active === 'reference')" placement="bottomLeft" trigger="click">
        <template #content><slot name="valueMenu" /></template>
        <span class="operand">
          <StepValue v-if="active === 'value' && field" :field="field" :value="value" :incomplete="incomplete"
            :unit="unit" required @change="change" @enter="emit('enter')" />
          <slot v-else name="value">
            <ProcessPhrase :text="text" :class="{ numeric }" :disabled="disabled" @edit="emit('edit', 'value')" />
          </slot>
        </span>
      </a-popover>
    </template>
  </I18nT>
</template>

<style scoped src="./step-editor.css"></style>
<style scoped>
.operation-select :deep(.ant-select-selection-item) { color: var(--jet-theme-primary, var(--ant-color-link)); }
.operand { display: inline-flex; max-width: 100%; align-items: center; flex-wrap: wrap; gap: 0 2px; }
.comparison {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  max-width: 100%;
  vertical-align: middle;
  gap: 0 2px;
}
</style>
