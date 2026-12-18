import { type PropType, type ExtractPropTypes, computed, ref, reactive, watch, isRef } from 'vue'
import { DatePicker, RangePicker } from 'ant-design-vue'
import { componentProps, componentType } from './setting'
import { getTermOptions, getItemDefaultValue } from './util'
import { useLocaleReceiver } from '../LocaleReciver'
import type { SearchItemData } from './typing'
import { useColumnsMap, useDefaultValue, useOptionMap } from './hooks'
import { isArray, isFunction } from 'lodash-es'
import useSearchStyle from './style'

export const searchItemProps = {
  column: {
    type: [String, Number, Array] as PropType<SearchItemData['column']>
  },
  value: {
    type: String
  },
  termType: {
    type: String,
    default: 'like'
  },
  type: {
    type: String,
    default: 'or'
  },
  expand: {
    type: Boolean,
    default: false
  },
  onlyValue: {
    type: Boolean,
    default: true
  },
  labelWidth: {
    type: Number,
    default: 40
  },
  index: {
    type: Number,
    default: 1
  }
}

export function useSearchItem(
  props: Readonly<ExtractPropTypes<typeof searchItemProps>>,
  emit: (event: 'update:value' | 'update:termType' | 'update:type' | 'update:column', value: unknown) => void
) {
  const termsModel = reactive<SearchItemData>({
    type: props.type || 'or',
    value: props.value || '',
    termType: props.termType || 'like',
    column: props.column || undefined
  })

  const [contextLocale] = useLocaleReceiver('Search')
  const optionsMap = useOptionMap()
  const columnsMap = useColumnsMap()
  const columnsValues = useDefaultValue()
  const targetComponents = ref<{ type?: string; label?: string; name?: any; props?: Record<string, any> }>({})
  const valueOptions = ref()

  const btwKeys = computed(() => {
    const record = findItemByColumn()
    if (record?.search.isBtw && Array.isArray(record.search.isBtw)) {
      return [...record.search.isBtw, 'in', 'nin', 'btw', 'nbtw']
    }

    return ['in', 'nin', 'btw', 'nbtw']
  })

  const prefixCls = computed(() => 'JSearch')
  const [, hashId] = useSearchStyle(prefixCls)
  const termTypeOptions = computed(() => {
    const columnTarget = findItemByColumn()
    const columnSearch = columnTarget?.search

    let _termsOptions = getTermOptions(targetComponents.value.type, contextLocale.value)

    if (columnSearch?.termOptions) {
      _termsOptions = columnSearch.termOptions
    } else if (columnSearch?.termFilter?.length) {
      _termsOptions = _termsOptions.filter((item) => !columnSearch.termFilter?.includes(item.value))
    }

    return _termsOptions
  })

  const columnOptions = computed(() => {
    return Object.values(columnsMap.value)
      .sort((a, b) => (a._sort_index ?? 0) - (b._sort_index ?? 0))
      .map((item) => ({ label: item.title, value: String(item.dataIndex) }))
  })

  const findItemByColumn = () => {
    return columnsMap.value[termsModel.column as string]
  }

  const findOptionsByColumn = () => {
    return optionsMap.value[termsModel.column as string]
  }

  /**
   * 处理options
   * @param _options
   */
  const handleColumnsOptions = async (_options: any) => {
    if (isFunction(_options)) {
      valueOptions.value = await _options()
      optionsMap.value[String(props.column)] = [...valueOptions.value]
    } else if (isArray(_options)) {
      valueOptions.value = _options
    } else if (isRef(_options) || (_options && typeof _options === 'object' && 'value' in _options)) {
      valueOptions.value = _options.value
    }
  }

  const onTypeChange = () => {
    emit('update:type', termsModel.type)
  }

  const onColumnChange = (column: unknown) => {
    if (typeof column !== 'string' && typeof column !== 'number') return
    termsModel.column = column
    const record = findItemByColumn()
    const defaultValue = getItemDefaultValue(record, columnsValues.value)
    // 处理默认选项
    termsModel.termType = defaultValue.termType
    // 处理默认值
    termsModel.value = defaultValue.value

    emit('update:column', termsModel.column)
    onTermTypeChange()
    onValueChange()
  }

  const normalizeTermsModelValue = () => {
    const isBtw = btwKeys.value.includes(termsModel.termType)

    if ([componentType.treeSelect, componentType.select].includes(targetComponents.value.type as any)) {
      handleTermsModelValue(isBtw)
      return
    }

    if (targetComponents.value.type === componentType.date) {
      const isDateRange = ['btw', 'between'].includes(termsModel.termType)
      termsModel.value = isDateRange ? [] : Array.isArray(termsModel.value) ? termsModel.value[0] : termsModel.value
    }
  }

  const onTermTypeChange = () => {
    normalizeTermsModelValue()
    emit('update:termType', termsModel.termType)
    onValueChange()
  }

  const onValueChange = () => {
    emit('update:value', termsModel.value)
  }
  const handleTermsModelValue = (isBtw: boolean) => {
    if (isBtw) {
      if (termsModel.value && !Array.isArray(termsModel.value)) {
        termsModel.value = [termsModel.value]
      } else if (!termsModel.value) {
        termsModel.value = []
      }
    } else {
      if (termsModel.value && Array.isArray(termsModel.value)) {
        termsModel.value = termsModel.value[0]
      } else if (!termsModel.value) {
        termsModel.value = undefined
      }
    }
  }

  watch(
    () => [targetComponents.value.name, termsModel.termType],
    () => {
      const isBtw = btwKeys.value.includes(termsModel.termType)

      if (targetComponents.value.type === componentType.treeSelect) {
        targetComponents.value.props = {
          ...targetComponents.value.props,
          multiple: isBtw
        }
        handleTermsModelValue(isBtw)
      } else if (targetComponents.value.type === componentType.select) {
        targetComponents.value.props = {
          ...targetComponents.value.props,
          mode: isBtw ? 'multiple' : 'combobox'
        }
        handleTermsModelValue(isBtw)
      } else if (
        targetComponents.value.type === componentType.date &&
        ['btw', 'between'].includes(termsModel.termType)
      ) {
        // 当日期类型选择了 btw 时，切换到 RangePicker 组件
        targetComponents.value.name = RangePicker
      } else if (
        targetComponents.value.type === componentType.date &&
        !['btw', 'between'].includes(termsModel.termType)
      ) {
        // 当 RangePicker 取消 btw 时，切换回 DatePicker 组件
        targetComponents.value.name = DatePicker
      }

      normalizeTermsModelValue()
    },
    { immediate: true, deep: true }
  )

  watch(
    () => [termsModel.column, columnsMap.value],
    async () => {
      // 根据column从map中获取record，再解析search属性
      const record = findItemByColumn()
      if (!record) return

      const options = findOptionsByColumn()

      targetComponents.value = componentProps(record.search)
      targetComponents.value.label = typeof record.title === 'string' ? record.title : undefined

      //  处理options
      if (options) {
        valueOptions.value = options
      } else {
        await handleColumnsOptions(record.search.options)
      }
    },
    { immediate: true, deep: true }
  )

  watch(
    () => [props.value, props.termType, props.column, props.type],
    () => {
      termsModel.value = props.value
      termsModel.termType = props.termType
      termsModel.column = props.column
      termsModel.type = props.type
    }
  )
  return {
    termsModel,
    contextLocale,
    hashId,
    targetComponents,
    valueOptions,
    columnOptions,
    termTypeOptions,
    onColumnChange,
    onTermTypeChange,
    onValueChange,
    onTypeChange
  }
}
