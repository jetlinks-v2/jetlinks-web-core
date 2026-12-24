<template>
  <template v-if="['byte', 'short', 'int', 'integer', 'long', 'bigint', 'float', 'double', 'number', 'decimal'].includes(_type)">
    <a-input-number
      v-bind="componentsProps"
      v-model:value="_value"
      style="width: 100%"
      @change="onChange"
    />
  </template>
  <template v-else-if="['date'].includes(_type)">
    <a-date-picker
      style="width: 100%"
      v-model:value="_value"
      v-bind="componentsProps"
      @change="onChange"
    />
  </template>
  <template v-else-if="['time'].includes(_type)">
    <a-time-picker
      style="width: 100%"
      v-model:value="_value"
      v-bind="componentsProps"
      @change="onChange"
    />
  </template>
  <template v-else-if="['boolean', 'enum'].includes(_type)">
    <a-select
      v-model:value="_value"
      v-bind="componentsProps"
      @change="onChange"
    />
  </template>
  <template v-else-if="['geoPoint'].includes(_type)">
    <SelectAMap
      v-model:point="_value"
      @change="onChange"
    />
  </template>
  <template v-else-if="['password'].includes(_type)">
    <a-input-password
      v-bind="componentsProps"
      v-model:value="_value"
      @change="onChange"
    />
  </template>
  <template v-else-if="['array', 'object'].includes(_type)">
    <InputMonacoEditor
      v-bind="componentsProps"
      :type="_type"
      v-model="_value"
      @change="onChange"
    />
  </template>
  <template v-else-if="['file'].includes(_type)">
    <a-input
      v-model:value="_value"
      allowClear
      v-bind="componentsProps"
      @change="onChange"
    >
      <template #addonAfter>
        <a-upload
          :headers="getUploadHeaders()"
          :action="FileStaticPath()"
          :showUploadList="false"
          name="file"
          @change="handleFileChange"
        >
          <AIcon type="UploadOutlined" />
        </a-upload>
      </template>
    </a-input>
  </template>
  <a-input
    v-model:value="_value"
    v-bind="componentsProps"
    v-else
    @change="onChange"
  />
</template>

<script setup>
import InputMonacoEditor from './InputMonacoEditor.vue'
import dayjs from 'dayjs'
import { FileStaticPath } from '@jetlinks-web-core/services/file-address'
import { useI18n } from 'vue-i18n'
import { computed, ref, watch } from 'vue'
import { getUploadHeaders } from '../../utils/request-context'

const props = defineProps({
  item: {
    type: Object,
    default: () => ({})
  },
  // 由宿主按原始输入校验时，不能让数值控件在失焦时自动截断或四舍五入。
  preserveNumber: Boolean,
  modelValue: {
    type: [String, Number, Boolean, Object, Array]
  }
})

const emits = defineEmits(['update:modelValue', 'change'])
const { t: $t } = useI18n()
const _value = ref()

const _type = computed(() => {
  const __valueType = props.item.valueType
  if (__valueType.type === 'date' && __valueType.format === 'hh:mm:ss') {
    return 'time'
  }
  return __valueType.type
})

const handleFileChange = async (info) => {
  if (info.file.status === 'done') {
    let url = info.file.response?.result?.accessUrl

    if (props.handleFileChange) {
      url = await props.handleFileChange(info, info.file.response)
    }
    _value.value = url
    emits('update:modelValue', url)
    emits('change', url)
  }
}

const componentsProps = computed(() => {
  const _valueType = props.item.valueType || {}
  switch (_type.value) {
    case 'byte':
    case 'short':
    case 'int':
    case 'integer':
    case 'bigint':
    case 'long':
    case 'float':
    case 'double':
    case 'number':
    case 'decimal':
      if (props.preserveNumber) return { stringMode: true, placeholder: $t('MetadataValueItem.index.6754398-1') }
      return {
        precision: ['byte', 'short', 'int', 'integer', 'long', 'bigint'].includes(_type.value) ? 0 : _valueType.scale,
        stringMode: ['long', 'bigint', 'decimal'].includes(_type.value) || typeof props.modelValue === 'string',
        min: _valueType.min,
        max: _valueType.max,
        placeholder: $t('MetadataValueItem.index.6754398-1')
      }
    case 'boolean':
      return {
        options: [
          {
            label: _valueType.trueText || $t('MetadataValueItem.true'),
            value: 'true'
          },
          {
            label: _valueType.falseText || $t('MetadataValueItem.false'),
            value: 'false'
          }
        ],
        placeholder: $t('MetadataValueItem.index.6754398-2')
      }
    case 'date':
      return {
        placeholder: $t('MetadataValueItem.index.6754398-2'),
        showTime: _valueType.format !== 'yyyy-MM-dd' && props.item.expands?.fieldType !== 'DATE'
      }
    case 'string':
      return {
        maxLength: _valueType.expands?.maxLength,
        placeholder: $t('MetadataValueItem.index.6754398-1')
      }
    case 'enum':
      return {
        options: _valueType.elements || [],
        fieldNames: { label: 'text', value: 'value' },
        mode: _valueType.multi ? 'multiple' : undefined,
        placeholder: $t('MetadataValueItem.index.6754398-2')
      }
    case 'object':
    case 'array':
      return {}
  }
  return {
    placeholder: $t('MetadataValueItem.index.6754398-1')
  }
})

const onChange = (value) => {
  let __value = _value.value
  if (_type.value === 'boolean') {
    const metadata = props.item.valueType
    __value =
      __value === 'true' ? metadata.trueValue ?? true : __value === 'false' ? metadata.falseValue ?? false : null
  }
  if (_type.value === 'time' || _type.value === 'date') {
    __value = value == null ? null : dayjs(value).valueOf()
  }
  emits('update:modelValue', __value)
  emits('change', __value)
}

watch(
  [() => props.modelValue, () => props.item.valueType],
  ([val]) => {
    if (_type.value === 'time' || _type.value === 'date') {
      _value.value = val != null ? dayjs(val) : undefined
    } else if (_type.value === 'boolean') {
      const metadata = props.item.valueType
      _value.value = Object.is(val, metadata.trueValue ?? true)
        ? 'true'
        : Object.is(val, metadata.falseValue ?? false)
        ? 'false'
        : undefined
    } else {
      _value.value = val
    }
  },
  {
    immediate: true,
    deep: true
  }
)
</script>

<style scoped></style>
