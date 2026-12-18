import { onBeforeUnmount, computed, shallowReactive, watch, provide, toRaw, shallowRef, ref } from 'vue'
import { get, isArray } from 'lodash-es'
import { useProvideFormItemContext } from 'ant-design-vue/es/form/FormItemContext'
import Schema from 'async-validator'
import { useInjectError, useInjectForm, useTableWrapper } from './hooks'
import { TABLE_FORM_ITEM_ERROR } from './consts'
import genEditTableStyle from './style'

export interface FormItemProps {
  name?: string | (string | number)[]
  required?: boolean
  rules?: any[]
}

export function useEditField(props: FormItemProps, emit: (event: 'change') => void) {
  const prefixCls = computed(() => 'jetlinks-edit-table')
  const [, hashId] = genEditTableStyle(prefixCls)
  const visible = ref(false)

  const context = useInjectForm()
  const globalErrorMessage = useInjectError()
  const tableWrapperRef = useTableWrapper() as any

  let hideTimer: ReturnType<typeof setTimeout> | null = null

  // 缓存 Schema 实例，避免重复创建
  let cachedSchema: Schema | null = null
  let cachedRulesHash: string | null = null

  // 计算字段路径 - 简化逻辑
  const fieldPath = computed<(string | number)[]>(() => {
    if (!props.name) return []
    return isArray(props.name) ? props.name : [props.name]
  })

  // 事件key - 使用 shallowRef 优化
  const eventKey = computed(() => fieldPath.value.join('-'))

  // 字段名（最后一个路径部分）
  const fieldName = computed(() => {
    const path = fieldPath.value
    return path.length > 0 ? path[path.length - 1] : undefined
  })

  // 行索引
  const rowIndex = computed(() => {
    const path = fieldPath.value
    return path.length > 0 ? Number(path[0]) : 0
  })

  // 字段值 - 优化访问路径
  const fieldValue = computed(() => {
    if (!context.dataSource?.value || !props.name) return undefined
    const dataSource = context.dataSource.value
    const path = fieldPath.value

    // 快速路径：单层访问
    if (path.length === 1) {
      return dataSource[path[0] as any]
    }

    // 快速路径：双层访问（最常见的情况：dataSource[index][field]）
    if (path.length === 2) {
      const item = dataSource[path[0] as any]
      return item ? item[path[1] as any] : undefined
    }

    // 深层路径：使用 lodash.get
    return get(dataSource, props.name)
  })

  // 错误状态 - 使用 shallowReactive 减少响应式开销
  const errorState = shallowReactive({
    message: '',
    visible: false
  })

  // 向下提供错误状态
  provide(TABLE_FORM_ITEM_ERROR, errorState)

  const popContainer = (e: HTMLElement) => tableWrapperRef?.value || e.parentElement || document.body

  const removeTimer = () => {
    if (hideTimer) {
      clearTimeout(hideTimer)
      hideTimer = null
    }
  }

  const showErrorTip = (msg: string) => {
    removeTimer()
    errorState.message = msg
    errorState.visible = true
  }

  const hideErrorTip = () => {
    errorState.visible = false
    removeTimer()
    hideTimer = setTimeout(() => {
      errorState.message = ''
    }, 300)
  }

  // 获取当前字段的校验规则 - 缓存规则
  const getFieldRules = () => {
    // 优先使用 props.rules
    if (props.rules && props.rules.length > 0) {
      return props.rules
    }

    // 从 context 中获取规则
    if (context.rules?.value && fieldName.value) {
      const rules = context.rules.value[fieldName.value as string]
      if (Array.isArray(rules)) {
        return rules
      }
    }

    // 如果 required 但没有规则，创建默认必填规则
    if (props.required) {
      return [{ required: true, message: `${fieldName.value} 不能为空` }]
    }

    return []
  }

  // 获取或创建 Schema 实例
  const getSchema = (): Schema | null => {
    const rules = getFieldRules()

    if (!rules || rules.length === 0) {
      cachedSchema = null
      cachedRulesHash = null
      return null
    }

    // 简单的规则哈希检查
    const rulesHash = JSON.stringify(rules)
    if (cachedRulesHash === rulesHash && cachedSchema) {
      return cachedSchema
    }

    // 创建新的 Schema
    const descriptor = {
      [fieldName.value as string]: rules
    }
    cachedSchema = new Schema(descriptor)
    cachedRulesHash = rulesHash

    return cachedSchema
  }

  // 使用 async-validator 执行校验
  const validateField = (): Promise<void> => {
    return new Promise((resolve, reject) => {
      const schema = getSchema()

      if (!schema) {
        hideErrorTip()
        context.removeFieldError?.(eventKey.value)
        resolve()
        return
      }

      const data = {
        [fieldName.value as string]: toRaw(fieldValue.value)
      }

      schema.validate(data, { firstFields: true }, (errors) => {
        if (errors && errors.length > 0) {
          const errorMsg = errors[0].message || '校验失败'
          showErrorTip(errorMsg)
          context.addFieldError?.(eventKey.value, errorMsg)
          reject(errors)
        } else {
          hideErrorTip()
          context.removeFieldError?.(eventKey.value)
          resolve()
        }
      })
    })
  }

  // 兼容旧API的校验方法
  const validateRules = () => {
    // 如果 context 提供了 validateItem，使用它来保持兼容性
    if (context.validateItem) {
      const promise = context.validateItem({ [fieldName.value as string]: fieldValue.value }, rowIndex.value)

      promise
        .then(() => {
          hideErrorTip()
          context.removeFieldError?.(eventKey.value)
        })
        .catch((res: any) => {
          const error = res?.filter((item: any) => item.field === fieldName.value) || []
          if (error.length === 0) {
            hideErrorTip()
            context.removeFieldError?.(eventKey.value)
          } else {
            removeTimer()
            errorState.message = error[0]?.message || errorState.message
            errorState.visible = !!error.length
            context.addFieldError?.(eventKey.value, errorState.message)
          }
        })

      return promise
    }

    // 使用本地校验
    return validateField()
  }

  const onFieldBlur = () => {
    // 失焦时校验，减少实时校验的性能开销
    validateRules()
  }

  const onFieldChange = () => {
    emit('change')
  }

  // 监听全局错误变化 - 使用精确的 key 监听
  const currentEventKey = shallowRef('')

  watch(
    () => eventKey.value,
    (newKey) => {
      currentEventKey.value = newKey
    },
    { immediate: true }
  )

  watch(
    () => {
      const key = currentEventKey.value
      return key ? globalErrorMessage?.value?.[key] : undefined
    },
    (errorMsg) => {
      if (errorMsg) {
        showErrorTip(errorMsg)
      } else if (errorState.visible) {
        hideErrorTip()
      }
    },
    { immediate: true }
  )

  // 注册到 ant-design-vue form context - 延迟计算
  const fieldId = computed(() => {
    const path = fieldPath.value
    if (path.length === 0) return ''
    const [index, ...extra] = path
    return `${index}-${extra.join('.')}`
  })

  useProvideFormItemContext(
    {
      id: fieldId,
      onFieldChange,
      onFieldBlur,
      clearValidate: hideErrorTip
    },
    computed(() => !!fieldValue.value)
  )

  // 行复用时同步更新字段注册，组件销毁时 watch 清理旧键。不同表格不共用字段池。
  watch(
    eventKey,
    (key, _, onCleanup) => {
      if (!key || !props.name) return
      context.addField?.(key, {
        fieldName: fieldName.value,
        eventKey: key,
        names: props.name,
        validateRules,
        showErrorTip
      })
      onCleanup(() => context.removeField?.(key))
    },
    { immediate: true }
  )
  onBeforeUnmount(removeTimer)

  return {
    hashId,
    visible,
    errorState,
    eventKey,
    popContainer,
    validateField,
    validateRules,
    showErrorTip,
    hideErrorTip
  }
}
