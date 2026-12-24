<!-- 参数类型输入组件 -->
<template>
  <div class="value-item-warp">
    <Select
      v-if="typeMap.get(itemType) === 'select'"
      v-model:value="myValue"
      allowClear
      v-bind="bindProps"
      @change="(_, options) => onChange(options)"
    />
    <DatePicker
      v-else-if="typeMap.get(itemType) === 'date'"
      v-model:value="myValue"
      :valueFormat="valueFormat || 'YYYY-MM-DD HH:mm:ss'"
      allowClear
      showTime
      v-bind="bindProps"
      @change="onChange"
    />
    <TimePicker
      v-else-if="typeMap.get(itemType) === 'time'"
      v-model:value="myValue"
      :valueFormat="valueFormat || 'HH:mm:ss'"
      allowClear
      v-bind="bindProps"
      @change="onChange"
    />
    <InputNumber
      v-else-if="numberOptions"
      v-model:value="myValue"
      v-bind="{ ...numberOptions, ...bindProps }"
      style="width: 100%"
      @change="onChange"
    />
    <Input
      v-else-if="typeMap.get(itemType) === 'file'"
      v-model:value="myValue"
      allowClear
      :placeholder="locale.placeholder"
      v-bind="bindProps"
      @change="onChange"
    >
      <template #addonAfter>
        <Upload
          :action="action"
          :headers="headers"
          :showUploadList="false"
          name="file"
          @change="handleFileChange"
        >
          <AIcon type="UploadOutlined" />
        </Upload>
      </template>
    </Input>
    <InputPassword
      v-else-if="typeMap.get(itemType) === 'password'"
      v-model:value="myValue"
      allowClear
      type="password"
      v-bind="bindProps"
      @change="onChange"
    />
    <Input
      v-else
      v-model:value="myValue"
      allowClear
      type="text"
      v-bind="bindProps"
      @change="onChange"
    />
  </div>
</template>

<script lang="ts" setup>
import { Select, DatePicker, TimePicker, Input, InputNumber, InputPassword, Upload } from 'ant-design-vue'
import { useValueItem, valueItemProps, type Emits } from './useValueItem'
defineOptions({ name: 'JValueItem' })
const emit = defineEmits<Emits>()
const props = defineProps(valueItemProps)
const { typeMap, locale, numberOptions, myValue, bindProps, onChange, handleFileChange } = useValueItem(props, emit)
</script>
