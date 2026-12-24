import { type CSSProperties, type PropType, type ExtractPropTypes, ref, watch, computed } from 'vue'
import { useLocaleReceiver } from '../LocaleReciver'
import { componentsType } from './util'
import { omit } from 'lodash-es'

export type Emits = {
  (e: 'update:modelValue', data: string | number | boolean): void
  (e: 'change', data: any, item?: any): void
}

export const valueItemProps = {
  // 组件双向绑定的值
  modelValue: {
    type: [Number, String],
    default: ''
  },
  // 组件类型
  itemType: {
    type: String,
    default: 'string'
  },
  // 多选框
  mode: {
    type: String as PropType<'multiple' | 'tags' | 'combobox' | ''>,
    default: undefined
  },
  placeholder: String,
  options: Array, // 下拉选择框下拉数据
  style: Object as PropType<CSSProperties>,
  class: String,
  valueFormat: String,
  action: [String, Function] as PropType<import('ant-design-vue').UploadProps['action']>,
  headers: Object,
  disabled: Boolean,
  extraProps: {
    type: Object,
    default: () => ({})
  },
  handleFileChange: {
    type: Function
  }
}

export function useValueItem(props: Readonly<ExtractPropTypes<typeof valueItemProps>>, emit: Emits) {
  const [locale] = useLocaleReceiver('ValueItem')
  const numberOptions = computed(() => {
    if (props.itemType === 'int') return { precision: 0, min: -2147483648, max: 2147483647 }
    const range = { min: -999999999999999, max: 999999999999999 }
    if (props.itemType === 'long') return { ...range, precision: 0 }
    if (props.itemType === 'double' || props.itemType === 'float') return range
    return undefined
  })
  const typeMap = new Map(Object.entries(componentsType))

  const myValue = ref<any>(undefined)

  const bindProps = computed<Record<string, unknown>>(() => {
    return Object.assign(omit(props, ['extraProps']), props.extraProps)
  })

  const onChange = (e: unknown) => {
    emit('update:modelValue', myValue.value)
    emit('change', e instanceof Event && e.target instanceof HTMLInputElement ? e.target.value : e)
  }

  const handleFileChange = async (info: any) => {
    if (info.file.status === 'done') {
      let url = info.file.response?.result?.accessUrl

      if (props.handleFileChange) {
        url = await props.handleFileChange(info, info.file.response)
      }
      myValue.value = url
      emit('update:modelValue', url)
      emit('change', url)
    }
  }

  watch(
    () => props.modelValue,
    () => {
      myValue.value = props.modelValue
    },
    { immediate: true }
  )
  return { typeMap, locale, numberOptions, myValue, bindProps, onChange, handleFileChange }
}
