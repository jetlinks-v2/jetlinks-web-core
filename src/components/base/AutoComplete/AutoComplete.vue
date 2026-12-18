<template>
  <Select
    v-if="props.multiple"
    :value="myValue"
    allowClear
    v-bind="componentProps"
    mode="tags"
    :options="displayOptions"
    style="width: 100%"
    @select="onSelect"
    @search="handleSearch"
    @change="handleMultipleChange"
  />
  <AutoComplete
    v-else
    :value="myValue"
    allowClear
    v-bind="componentProps"
    :options="displayOptions"
    style="width: 100%"
    @select="onSelect"
    @search="handleSearch"
    @change="handleSingleChange"
    @blur="handleSingleBlur"
  />
</template>

<script lang="ts" setup>
import { AutoComplete, Select } from 'ant-design-vue'
import { useAutoComplete, autoCompleteProps, type Emit } from './useAutoComplete'
defineOptions({ name: 'JAutoComplete' })
const props = defineProps(autoCompleteProps)
const emit = defineEmits<Emit>()
const {
  myValue,
  componentProps,
  displayOptions,
  onSelect,
  handleSearch,
  handleMultipleChange,
  handleSingleChange,
  handleSingleBlur
} = useAutoComplete(props, emit)
</script>
