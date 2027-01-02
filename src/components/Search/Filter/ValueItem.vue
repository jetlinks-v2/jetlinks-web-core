<script setup>
import { Input, InputNumber } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import Tree from './ValueComponents/Tree.vue'
import DatePicker from './ValueComponents/DatePicker.vue'
import RangePicker from './ValueComponents/RangePicker.vue'
import ConditionDurationValueEditor from '../../ConditionFilter/ConditionDurationValueEditor.vue'
import { useColumnItemOptions, useColumnsMap } from './hooks/useSearchEngine'
import { isArrayTermType, isRangeTermType, isSetTermType } from './setting'
import { normalizeOptionTree } from './utils'

const props = defineProps({
  value: {
    type: [String, Number, Boolean, Array, Object],
    default: undefined,
  },
  column: {
    type: String,
    default: undefined,
  },
  termType: {
    type: String,
    default: undefined,
  },
  showAction: {
    type: Boolean,
    default: true,
  },
  embedded: {
    type: Boolean,
    default: false,
  },
})

const optionsContent = useColumnItemOptions()
const columnsMap = useColumnsMap()
const myValue = ref()
const { t: $t } = useI18n()

const emit = defineEmits(['change', 'update:value', 'submit'])

const columnItem = computed(() => {
  if (!props.column) {
    return null
  }
  return columnsMap[props.column]
})

const type = computed(() => {
  return columnItem.value?.search?.type || 'string'
})

const options = computed(() => {
  if (!props.column) {
    return []
  }
  const data = optionsContent[props.column] || []
  return normalizeOptionTree(data)
})

const isRangeMode = computed(() => {
  return ['date', 'time', 'timeRange', 'rangePicker'].includes(type.value) && isRangeTermType(props.termType)
})

const isDateMode = computed(() => {
  return ['date', 'time', 'timeRange', 'rangePicker'].includes(type.value) && !isArrayTermType(props.termType)
})

const dateShortcutMode = computed(() => {
  if (!['date', 'time', 'timeRange', 'rangePicker'].includes(type.value)) {
    return undefined
  }

  if (isRangeMode.value && ['btw', 'nbtw'].includes(props.termType || '')) {
    return 'range'
  }

  if (isDateMode.value && props.termType === 'gte') {
    return 'start'
  }

  if (isDateMode.value && props.termType === 'lte') {
    return 'end'
  }

  return undefined
})

const isMultipleMode = computed(() => {
  return isArrayTermType(props.termType)
})

const showBtn = computed(() => {
  return props.showAction && (isScalarSetMode.value || !['date', 'time', 'timeRange', 'rangePicker'].includes(type.value))
})

const isNumberRangeMode = computed(() => {
  return type.value === 'number' && isRangeTermType(props.termType)
})

const isScalarSetMode = computed(() => isSetTermType(props.termType) && ['string', 'number', 'date', 'time', 'timeRange', 'rangePicker'].includes(type.value))
const setValues = computed(() => Array.isArray(myValue.value) && myValue.value.length ? myValue.value : [undefined])
const onSetValueChange = (index, value) => {
  const values = [...setValues.value]
  values[index] = value
  myValue.value = values
}
const addSetValue = () => { myValue.value = [...setValues.value, undefined] }
const removeSetValue = (index) => { myValue.value = setValues.value.filter((_, i) => i !== index) }

const onSubmit = () => {
  emit('change', myValue.value)
}

// 自定义编辑器先更新 v-model 再确认，直接传递当前值，避免等待异步 watch 回填。
const onComponentSubmit = () => emit('submit', cloneValue(myValue.value))

const onInputChange = (e) => {
  myValue.value = e.target.value
}

const numberValue = (value) => typeof value === 'string' ? columnItem.value?.search?.parseNumber?.(value) ?? value : value

const onNumberChange = (value) => {
  myValue.value = numberValue(value)
}

const onRangeNumberChange = (value, index) => {
  const values = Array.isArray(myValue.value) ? [...myValue.value] : [undefined, undefined]
  values[index] = numberValue(value)
  myValue.value = values
}

const cloneValue = (value) => {
  return Array.isArray(value) ? [...value] : value
}

const isSameValue = (source, target) => {
  if (Array.isArray(source) || Array.isArray(target)) {
    if (!Array.isArray(source) || !Array.isArray(target) || source.length !== target.length) {
      return false
    }

    return source.every((item, index) => Object.is(item, target[index]))
  }

  return Object.is(source, target)
}

const onValueChange = (e) => {
  myValue.value = e
  if (!showBtn.value) {
    onSubmit()
  }
}

watch(() => props.value, (val) => {
  const nextValue = cloneValue(val)

  if (!isSameValue(myValue.value, nextValue)) {
    myValue.value = nextValue
  }
}, { immediate: true })

watch(myValue, (val) => {
  if (!isSameValue(val, props.value)) {
    emit('update:value', cloneValue(val))
  }
}, { deep: true })
</script>

<template>
  <div class="filter-terms-value-item" :class="{ 'filter-terms-value-item--embedded': embedded }" :style="{ minWidth: embedded ? '0' : '7.5rem' }">

    <ConditionDurationValueEditor v-if="type === 'duration'" v-model:value="myValue" :term-type="termType" />
    <div v-else-if="isScalarSetMode" class="filter-terms-value-item__set">
      <div class="filter-terms-value-item__set-values">
        <div v-for="(value, index) in setValues" :key="index" class="filter-terms-value-item__set-row" role="group" :aria-label="$t('components.SearchFilter.multiValue.item', { index: index + 1 })">
          <ValueItem :value="value" :column="column" term-type="eq" :show-action="false" embedded
            @update:value="onSetValueChange(index, $event)" />
          <a-button type="text" :aria-label="$t('components.SearchFilter.multiValue.remove', { index: index + 1 })" @click="removeSetValue(index)"><AIcon type="CloseOutlined" /></a-button>
        </div>
      </div>
      <a-button type="link" @click="addSetValue"><AIcon type="PlusOutlined" />{{ $t('components.SearchFilter.multiValue.add') }}</a-button>
    </div>
    <div v-else-if="isNumberRangeMode" class="filter-terms-value-item__range">
      <a-input-number
        :value="Array.isArray(myValue) ? myValue[0] : undefined"
        class="filter-terms-value-item__range-input"
        v-bind="columnItem.search.componentProps"
        @change="(value) => onRangeNumberChange(value, 0)"
      />
      <span class="filter-terms-value-item__range-separator">{{ $t('components.SearchFilter.valueItem.rangeTo') }}</span>
      <a-input-number
        :value="Array.isArray(myValue) ? myValue[1] : undefined"
        class="filter-terms-value-item__range-input"
        v-bind="columnItem.search.componentProps"
        @change="(value) => onRangeNumberChange(value, 1)"
      />
    </div>
    <a-input-number
      v-else-if="type === 'number'"
      :value="myValue"
      style="width:100%"
      v-bind="columnItem.search.componentProps"
      @change="onNumberChange"
    />
    <Tree
      v-else-if="type === 'tree' || type === 'select' || type === 'treeSelect'"
      v-bind="columnItem.search.componentProps"
      :options="options"
      :multiple="isMultipleMode"
      v-model:value="myValue"
      @change="onValueChange"
    />
    <RangePicker
      v-else-if="isRangeMode"
      v-model:value="myValue"
      :shortcut-mode="dateShortcutMode === 'range' ? 'range' : undefined"
      v-bind="columnItem.search.componentProps"
      @change="onValueChange"
    />
    <DatePicker
      v-else-if="isDateMode"
      v-model:value="myValue"
      :picker-type="type"
      :shortcut-mode="dateShortcutMode"
      v-bind="columnItem.search.componentProps"
      @change="onValueChange"
    />
    <component
      v-else-if="type === 'component'"
      :is="columnItem.search.components"
      v-model:value="myValue"
      v-bind="columnItem.search.componentProps"
      @change="onValueChange"
      @submit="onComponentSubmit"
    />
    <a-input v-else v-model:value="myValue" style="width:100%" @change="onInputChange" />
    <div v-if="showBtn" style="text-align: right;padding-right: 0.625rem;">
      <a-button size="small" type="primary" @click="onSubmit">
        {{ $t('components.SearchFilter.valueItem.confirm') }}
      </a-button>
    </div>
  </div>
</template>

<style scoped>
.filter-terms-value-item {
  padding: 0.375rem;
  background-color: var(--bg);
  box-shadow: var(--shadow-1);
}
.filter-terms-value-item--embedded {
  padding: 0;
  box-shadow: none;
}
.filter-terms-value-item__range {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: var(--space-2);
}
.filter-terms-value-item__range-input {
  width: 100%;
}
.filter-terms-value-item__range-separator {
  color: var(--ink-4);
  font-size: var(--fs-14);
}
.filter-terms-value-item__set-values {
  display: grid;
  gap: var(--space-2);
  max-height: 240px;
  overflow: auto;
}
.filter-terms-value-item__set-row {
  display: flex;
  align-items: center;
  gap: var(--space-1);
}
.filter-terms-value-item__set-row > .filter-terms-value-item {
  flex: 1;
}
.filter-terms-value-item__set > .ant-btn-link {
  padding-inline: 0;
}
</style>
