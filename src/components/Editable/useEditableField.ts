import { useEditFocus } from './useEditFocus'
import { computed, nextTick, onBeforeUnmount, ref, useId, useSlots, watch, type Component } from 'vue'
import { DatePicker, Input, InputNumber, Select, TimePicker, TimeRangePicker } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'

type EditorType = 'string' | 'number' | 'select' | 'date' | 'time' | 'dateRange' | 'timeRange'

export interface EditableFieldProps {
  value?: unknown
  type?: EditorType
  mode?: 'detail' | 'form'
  allowCustom?: boolean
  componentProps?: Record<string, unknown>
}

export type EditableFieldEvents = { (event: 'update:value' | 'change', value: unknown): void }

/** 管理原位编辑草稿、提交取消和焦点回归。 */
export function useEditableField(
  props: Readonly<EditableFieldProps & Required<Pick<EditableFieldProps, 'type' | 'componentProps'>>>,
  emit: EditableFieldEvents
) {
  const controlProps = computed(() => {
    const options = { ...props.componentProps }
    delete options.value
    delete options['onUpdate:value']
    return options
  })

  const componentObj: Record<EditorType, Component> = {
    string: Input,
    number: InputNumber,
    select: Select,
    date: DatePicker,
    time: TimePicker,
    dateRange: DatePicker.RangePicker,
    timeRange: TimeRangePicker
  }

  const isEdit = ref(false)
  const editing = computed(() => props.mode === 'form' || isEdit.value)
  const _value = ref(props.value)
  const rootRef = ref<HTMLElement>()
  const triggerRef = ref<HTMLElement>()
  const inputRef = ref<HTMLElement>()
  const componentRef = ref<{ focus?: () => void }>()
  const popupOpen = ref(false)
  const searchValue = ref('')
  const { t } = useI18n()
  const slots = useSlots()
  const dropdownStyle = computed(() => {
    const style = props.componentProps.dropdownStyle
    return {
      minWidth: creatable.value || slots.option ? 'min(224px, calc(100vw - 24px))' : 'min(160px, calc(100vw - 24px))',
      maxWidth: 'calc(100vw - 24px)',
      ...(style && typeof style === 'object' ? style : {})
    }
  })
  const instanceId = useId()
  const controlId = computed(() =>
    typeof props.componentProps.id === 'string' ? props.componentProps.id : `editable-${instanceId}`
  )
  let generation = 0
  let popupKey: KeyboardEvent | undefined
  function capturePopupKey(event: KeyboardEvent) {
    popupKey =
      popupOpen.value && (event.key === 'Escape' || (event.key === 'Enter' && !event.ctrlKey && !event.metaKey))
        ? event
        : undefined
  }

  // 定义选择框类型
  const selectTypes = ['select', 'date', 'time', 'dateRange', 'timeRange']
  const multiple = computed(
    () => props.type === 'select' && ['multiple', 'tags'].includes(String(props.componentProps.mode))
  )
  const creatable = computed(() => props.type === 'select' && props.allowCustom && !multiple.value)
  const selectOptions = computed(() => {
    const options = Array.isArray(props.componentProps.options) ? props.componentProps.options : []
    if (!creatable.value) return options
    const values = options.map((option) => ({ ...option, title: option.title ?? option.label }))
    const value = props.value
    if (
      ((typeof value === 'string' && value !== '') || typeof value === 'number') &&
      !values.some((option) => option.value === value)
    )
      values.push({ value, label: String(value), title: String(value) })
    const query = searchValue.value.trim()
    if (query && !values.some((option) => String(option.value) === query || String(option.title) === query))
      values.push({ value: query, label: t('Editable.useCustomValue', { value: query }), title: query })
    return values
  })
  const filterCustomOptions = (query: string, option: { label?: unknown; value?: unknown }) =>
    [option.label, option.value].some((value) =>
      String(value ?? '')
        .toLocaleLowerCase()
        .includes(query.trim().toLocaleLowerCase())
    )
  const picker = computed(() => ['date', 'time', 'dateRange', 'timeRange'].includes(props.type))
  const rangePicker = computed(() => props.type === 'dateRange' || props.type === 'timeRange')
  // 候选层避开滚动编辑面裁剪，全屏时仍挂在全屏根内。
  const popupContainer = (element: HTMLElement) => element.ownerDocument.fullscreenElement ?? element.ownerDocument.body
  const copy = (value: unknown) => (Array.isArray(value) ? [...value] : value)
  const equal = (left: unknown, right: unknown) =>
    Array.isArray(left) && Array.isArray(right)
      ? left.length === right.length && left.every((value, index) => value === right[index])
      : left === right

  const disabled = computed(() => !!props.componentProps?.disabled)
  // 仅声明展示元数据的选项启用图文布局，保持其他原位编辑的默认行为。
  const richOptions = computed(
    () =>
      Array.isArray(props.componentProps.options) &&
      props.componentProps.options.some((item) => item.icon || item.description)
  )
  const selectedOption = computed(() =>
    props.type === 'select'
      ? selectOptions.value.find((item) => item.value === (isEdit.value ? props.value : _value.value))
      : undefined
  )
  const optionLabel = (value: unknown) =>
    Array.isArray(props.componentProps.options)
      ? (props.componentProps.options.find((option) => option.value === value)?.label ?? value)
      : value
  const draftLabel = computed(() => (Array.isArray(_value.value) ? _value.value.map(optionLabel).join(', ') : ''))

  const __value = computed(() => {
    const value = isEdit.value ? props.value : _value.value
    if (props.type === 'select') {
      if (Array.isArray(value)) return value.map(optionLabel).join(', ')
      return selectedOption.value?.label
    }
    return value ?? undefined
  })

  const onChange = () => {
    emit('update:value', _value.value)
    emit('change', _value.value)
  }

  function updateDraft(value: unknown) {
    if (disabled.value) return
    _value.value = value
    if (props.mode === 'form' && !selectTypes.includes(props.type)) onChange()
  }

  const focusInput = () => {
    // 原位编辑只切换焦点，不让浏览器将属性面板滚到输入框中线。
    const input = inputRef.value?.querySelector<HTMLElement>('input, textarea, [tabindex]:not([tabindex="-1"])')
    if (input) {
      input.focus({ preventScroll: true })
      return
    }
    componentRef.value?.focus?.()
  }

  const enterEdit = async () => {
    if (isEdit.value) return
    if (disabled.value) {
      isEdit.value = false
      return
    }
    const version = ++generation
    _value.value = copy(props.value)
    popupOpen.value = !!(props.componentProps.open ?? props.componentProps.defaultOpen ?? props.type === 'select')
    isEdit.value = true
    await nextTick()
    if (version === generation) focusInput()
  }

  const restoreFocus = useEditFocus(rootRef, triggerRef)
  const onValueChange = (returnFocus = true) => {
    if (!editing.value || disabled.value) return
    ++generation
    isEdit.value = false
    popupOpen.value = false
    searchValue.value = ''
    if (!equal(props.value, _value.value)) {
      onChange()
    }
    if (returnFocus && props.mode !== 'form') restoreFocus()
  }

  const cancel = (returnFocus = true) => {
    ++generation
    _value.value = copy(props.value)
    isEdit.value = false
    popupOpen.value = false
    searchValue.value = ''
    if (returnFocus) restoreFocus()
  }
  async function onFocusout(event: FocusEvent) {
    if (multiple.value) return
    const scope = event.currentTarget as HTMLElement
    if (scope.contains(event.relatedTarget as Node | null)) return
    const version = generation
    await nextTick()
    if (version !== generation || popupOpen.value || scope.contains(scope.ownerDocument.activeElement)) return
    if (selectTypes.includes(props.type)) cancel(false)
    else onValueChange(false)
  }
  // 输入类沿用失焦提交，补齐键盘提交与取消；选择类保留控件自身的Enter语义。
  const onKeydown = (event: KeyboardEvent) => {
    if (event.isComposing || event.defaultPrevented || popupKey === event) return
    if (props.mode === 'form' && !popupOpen.value) return
    if (event.key === 'Enter' && (event.target as HTMLElement | null)?.closest?.('button')) return
    if (event.key === 'Escape' && isEdit.value) {
      if (popupOpen.value) return
      event.preventDefault()
      event.stopPropagation()
      cancel()
    } else if (['Enter', ' '].includes(event.key) && !isEdit.value) {
      event.preventDefault()
      enterEdit()
    } else if (event.key === 'Enter' && multiple.value && (event.ctrlKey || event.metaKey)) {
      event.preventDefault()
      onValueChange()
    } else if (event.key === 'Enter' && !selectTypes.includes(props.type)) {
      event.preventDefault()
      onValueChange()
    }
  }

  // 根据组件类型返回对应的事件处理器
  const getEventHandlers = () => {
    if (selectTypes.includes(props.type)) {
      return {
        change: (value: unknown) => {
          _value.value = copy(value)
          if (!multiple.value) onValueChange()
        },
        ...(creatable.value
          ? {
              search: (value: string) => {
                searchValue.value = value
              }
            }
          : {}),
        [props.type === 'select' ? 'dropdownVisibleChange' : 'openChange']: (open: boolean) => {
          popupOpen.value = open
          if (!open) searchValue.value = ''
        }
      }
    } else {
      return {}
    }
  }

  watch(
    () => props.value,
    (newValue) => {
      _value.value = copy(newValue ?? undefined)
    },
    {
      immediate: true
    }
  )

  watch(disabled, (value) => {
    if (value) {
      cancel(false)
    }
  })
  const exposed = { edit: enterEdit }

  onBeforeUnmount(() => {
    ++generation
  })

  return {
    controlProps,
    componentObj,
    isEdit,
    editing,
    _value,
    rootRef,
    triggerRef,
    inputRef,
    componentRef,
    popupOpen,
    searchValue,
    dropdownStyle,
    controlId,
    capturePopupKey,
    selectTypes,
    multiple,
    creatable,
    selectOptions,
    filterCustomOptions,
    picker,
    rangePicker,
    popupContainer,
    disabled,
    richOptions,
    selectedOption,
    draftLabel,
    __value,
    updateDraft,
    enterEdit,
    onValueChange,
    cancel,
    onFocusout,
    onKeydown,
    getEventHandlers,
    exposed
  }
}
