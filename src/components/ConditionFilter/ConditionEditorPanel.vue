<script setup lang="ts">
import { defineAsyncComponent, type PropType } from 'vue'
import { useI18n } from 'vue-i18n'
import ConditionOptionPanel from './ConditionOptionPanel.vue'
import ConditionFieldHelp from './ConditionFieldHelp.vue'
import ValueItem from '../Search/Filter/ValueItem.vue'
import { useColumnItemOptions, useColumnsMap } from '../Search/Filter/hooks/useSearchEngine'
import type { ConditionFilterSubmitOptions, ConditionFilterTerm } from './types'
import { getConditionValueField, isConditionFieldArrayTermType, isConditionFieldRangeTermType, getNestedConditionFields } from './schema'
import { isNilValue } from './termValue'
import { fieldRequirement } from '../../object-capability/metadata'
import { buildQueryFilter, cloneTerms } from './utils'
import { isSetTermType } from '../Search/Filter/setting'

const props = defineProps({
  column: {
    type: String,
    default: undefined,
  },
  term: {
    type: Object as PropType<ConditionFilterTerm | undefined>,
    default: undefined,
  },
  keyword: {
    type: String,
    default: '',
  },
  seedValue: { default: undefined },
})

const emit = defineEmits<{
  (e: 'apply', value: ConditionFilterTerm, options?: ConditionFilterSubmitOptions): void
  (e: 'draft-change', value?: ConditionFilterTerm): void
}>()

const { t: $t } = useI18n()
const columnsMap = useColumnsMap()
const optionsMap = useColumnItemOptions()
const draftValue = ref<any>()
const inputError = ref<string>()
const NestedConditionFilter = defineAsyncComponent(() => import('./ConditionFilter.vue'))
const ObjectInputValue = defineAsyncComponent(() => import('../ObjectOverview/ObjectInputValue.vue'))

const currentColumn = computed(() => {
  if (!props.column) {
    return undefined
  }

  const column = columnsMap[props.column]
  const resolvedOptions = optionsMap[props.column]

  if (!column?.search || !Array.isArray(resolvedOptions) || !resolvedOptions.length) {
    return column
  }

  return {
    ...column,
    search: {
      ...column.search,
      options: resolvedOptions,
    },
  }
})

const title = computed(() => currentColumn.value?.title || '')
const termType = computed(() => props.term?.termType)
const valueField = computed(() => getConditionValueField(currentColumn.value?.search, termType.value))
watch(valueField, () => { inputError.value = undefined })
const nestedFields = computed(() => getNestedConditionFields(currentColumn.value?.search, termType.value))
const isNestedMode = computed(() => !!nestedFields.value?.length)
const optionPanelConfig = computed(() => currentColumn.value?.search?.optionPanel)
const isOptionPanelMode = computed(() => !isNestedMode.value && !valueField.value && (['select', 'tree', 'treeSelect'].includes(currentColumn.value?.search?.type || '') || !!optionPanelConfig.value?.loadOptions))
const hideTitle = computed(() => optionPanelConfig.value?.hideTitle ?? isOptionPanelMode.value)
const panelWidth = computed(() => isNestedMode.value || valueField.value ? 'min(420px, calc(100vw - 32px))' : `${optionPanelConfig.value?.width || (isOptionPanelMode.value ? 320 : 280)}px`)
const optionPanelValue = computed(() => draftValue.value)
const optionPanelOptions = computed(() => {
  const options = currentColumn.value?.search?.options
  return Array.isArray(options) ? options : []
})
const resolvedOptionPanelConfig = computed(() => ({
  ...optionPanelConfig.value,
  multiple: isConditionFieldArrayTermType(currentColumn.value?.search, termType.value),
}))

const cloneValue = (value: any) => {
  return Array.isArray(value) ? isNestedMode.value ? cloneTerms(value) : [...value] : value
}

const initDraft = () => {
  const search = currentColumn.value?.search

  if (!search) {
    draftValue.value = undefined
    return
  }

  draftValue.value = cloneValue(props.seedValue ?? props.term?.value ?? (valueField.value ? undefined : search.defaultValue))

  if (draftValue.value === undefined && isConditionFieldArrayTermType(search, termType.value)) {
    draftValue.value = isConditionFieldRangeTermType(search, termType.value) ? [undefined, undefined] : []
  }
}

const canApply = computed(() => {
  if (isNestedMode.value) return Array.isArray(draftValue.value) && buildQueryFilter(draftValue.value, nestedFields.value).terms.length > 0
  if (!termType.value) {
    return false
  }

  if (valueField.value) {
    if (inputError.value || isNilValue(draftValue.value)) return false
    const fields = valueField.value.valueType.properties
    if (fields?.length) {
      const filled = (field: typeof fields[number]) => !isNilValue(draftValue.value[field.id])
      return fields.some(filled) && fields.every(field => !fieldRequirement(field).required || filled(field))
    }
  }

  if (isConditionFieldRangeTermType(currentColumn.value?.search, termType.value)) {
    return Array.isArray(draftValue.value) && draftValue.value.length > 1 && draftValue.value.every(item => item !== undefined && item !== null && item !== '')
  }

  if (isConditionFieldArrayTermType(currentColumn.value?.search, termType.value)) {
    return Array.isArray(draftValue.value) && draftValue.value.length > 0 && draftValue.value.every(item => item !== undefined && item !== null && item !== '' && (typeof item !== 'number' || Number.isFinite(item)))
  }

  return draftValue.value !== undefined && draftValue.value !== null && draftValue.value !== ''
})

const shouldCloseOnValueUpdate = computed(() =>
  ['date', 'time', 'timeRange', 'rangePicker'].includes(currentColumn.value?.search?.type || '') && !isSetTermType(termType.value),
)

const setDraftValue = (value: any) => {
  draftValue.value = cloneValue(value)
}

const onValueItemUpdate = (value: any) => {
  setDraftValue(value)

  if (canApply.value) {
    onSubmit({
      close: shouldCloseOnValueUpdate.value,
      source: shouldCloseOnValueUpdate.value ? 'commit' : 'input',
    })
  }
}

// 显式确认使用事件携带的最新值；与普通输入共用提交调度，关闭由外层筛选器负责。
const onValueItemSubmit = (value: unknown) => {
  setDraftValue(value)
  onSubmit({ close: true, source: 'commit' })
}

const onSubmit = (options?: ConditionFilterSubmitOptions) => {
  if (!props.column || (!canApply.value && !options?.allowEmpty)) {
    return
  }

  emit(
    'apply',
    {
      column: props.column,
      termType: termType.value,
      value: cloneValue(draftValue.value),
    },
    options,
  )
}

const onConfirmKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Enter' && !event.isComposing && !isNestedMode.value && !valueField.value && !isOptionPanelMode.value && !shouldCloseOnValueUpdate.value) onSubmit()
}

watch(
  () => [props.column, props.term?.termType, props.term?.value, props.seedValue],
  () => {
    initDraft()
  },
  { immediate: true, deep: true },
)
</script>

<template>
  <div class="condition-editor-panel" :class="{ 'condition-editor-panel--compact': hideTitle }" :style="{ width: panelWidth }" @keydown="onConfirmKeydown">
    <div v-if="!hideTitle" class="condition-editor-panel__title" :class="{ 'condition-editor-panel__title--help': currentColumn?.help }">
      <span>{{ $t('components.ConditionFilter.editor.title', { title }) }}</span>
      <ConditionFieldHelp v-if="currentColumn?.help" :field="currentColumn" v-slot="{ onKeydown, setTrigger }">
        <button :ref="setTrigger" type="button" class="condition-editor-panel__help" :aria-label="$t('components.ConditionFilter.fieldHelp')" @click.stop @keydown="onKeydown"><AIcon type="QuestionCircleOutlined" /></button>
      </ConditionFieldHelp>
    </div>
    <div class="condition-editor-panel__body">
      <slot
        name="value"
        :field="currentColumn"
        :term="term"
        :column="column"
        :termType="termType"
        :value="draftValue"
        :setValue="setDraftValue"
        :submit="onSubmit"
      >
        <div v-if="isNestedMode || valueField" class="condition-editor-panel__nested">
          <ObjectInputValue v-if="valueField" :key="termType" :field="valueField" :context="{ mode: 'query' }"
            :model-value="draftValue" @update:model-value="setDraftValue" @validation="inputError = $event" />
          <NestedConditionFilter v-else :fields="nestedFields" :model-value="Array.isArray(draftValue) ? draftValue : []"
            :placeholder="currentColumn?.search?.nestedPlaceholder" @update:model-value="setDraftValue" />
          <span v-if="inputError" role="alert">{{ inputError }}</span>
          <a-button type="primary" size="small" :disabled="!canApply" @click="onSubmit({ close: true, source: 'commit' })">{{ $t('components.SearchFilter.valueItem.confirm') }}</a-button>
        </div>
        <ConditionOptionPanel
          v-else-if="isOptionPanelMode"
          :value="optionPanelValue"
          :keyword="keyword"
          :options="optionPanelOptions"
          :config="resolvedOptionPanelConfig"
          @update:value="setDraftValue"
          @submit="onSubmit"
        />
        <ValueItem
          v-else
          :value="draftValue"
          :column="column"
          :termType="termType"
          :show-action="false"
          embedded
          @update:value="onValueItemUpdate"
          @submit="onValueItemSubmit"
        />
      </slot>
    </div>
  </div>
</template>

<style scoped lang="less">
.condition-editor-panel {
  padding: var(--space-3);
  background: var(--color-jet-bg-elevated);
  border: 1px solid var(--color-jet-border-secondary);
  border-radius: var(--radius-jet-lg);
  box-shadow: var(--jet-theme-shadow);

  &__nested { display: grid; gap: var(--space-3); > .ant-btn { justify-self: end; } }

  &--compact {
    padding: var(--space-2);
  }

  &__title {
    margin-bottom: 0.625rem;
    color: var(--color-jet-text-title);
    font-size: var(--fs-14);
    font-weight: 600;
    line-height: 1.375rem;

    &--help {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      > span { min-width: 0; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    }
  }

  &__help { display: inline-flex; align-items: center; flex: none; padding: 0; border: 0; background: transparent; color: var(--color-jet-text-secondary); cursor: help; line-height: inherit; }

  &__body {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }
}</style>
