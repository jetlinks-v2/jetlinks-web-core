import { watch, onMounted, onUnmounted, computed, ref, reactive, inject, type ExtractPropTypes } from 'vue'
import type { TableConfigType } from '../../ConfigProvider/context'
import { TableConfig } from '../../utils/constants'
import { useTableInject } from './useTableInject'
import { useProTableRequest } from './useProTableRequest'
import useProTableStyle from '../style'
import { onlyMessage } from '../../../../utils/shared/feedback'
import { useLocaleReceiver } from '../../LocaleReciver'
import type { proTableProps } from '../setting'

export function useProTable(
  props: Readonly<ExtractPropTypes<typeof proTableProps>>,
  emit: (event: 'requestError', error: unknown) => void
) {
  const tableConfig = inject<TableConfigType>(TableConfig, {
    pagination: {}
  })

  const myPagination = computed(() => {
    const globalPagination = tableConfig.pagination || {}
    let showQuickJumper = globalPagination.showQuickJumper ?? props.pagination.showQuickJumper ?? false

    return {
      showSizeChanger: true,
      size: 'default' as const,
      pageSizeOptions: ['12', '24', '48', '96'],
      ...globalPagination,
      ...props.pagination,
      showQuickJumper
    }
  })

  const container = ref<HTMLElement>()
  const loading = ref<boolean>(false)
  const _dataSource = ref<any[]>([])
  // Ant Table 还支持传入 Spin 配置，显式 spinning: false 不能被对象本身的真值覆盖。
  const effectiveLoading = computed(() => Boolean(loading.value || (
    typeof props.loading === 'object' && props.loading ? props.loading.spinning !== false : props.loading
  )))
  const showSkeleton = computed(() => props.skeleton !== false && effectiveLoading.value && !_dataSource.value.length)
  const _mode = ref<'TABLE' | 'CARD'>(props.mode || props.modeValue || 'CARD')
  const column = ref<number>(4)
  const page = reactive({
    pageIndex: 0,
    // 组件分页配置优先于全局默认值，确保首次请求与分页显示使用相同的条数。
    pageSize:
      props.pagination.pageSize ??
      props.pagination.defaultPageSize ??
      tableConfig.pagination?.pageSize ??
      tableConfig.pagination?.defaultPageSize ??
      12,
    total: 0,
    loading: false
  })

  const prefixCls = computed(() => 'pro-table')
  const [, hashId] = useProTableStyle(prefixCls)
  const [contextLocale] = useLocaleReceiver('ProTable')
  const extraSlots = ['headerRightRender', 'headerLeftRender', 'paginationRender', 'alertRender']

  const _rowSelection = useTableInject()

  const showAlert = computed(() => {
    return (
      props.alertShow && (props.rowSelection?.selectedRowKeys?.length || _rowSelection?.value?.selectedRowKeys?.length)
    )
  })

  const showPagination = computed(() => {
    return !!_dataSource.value.length && !props.noPagination && props.type === 'PAGE'
  })
  const onCheck = (e: { target: { value: 'TABLE' | 'CARD' } }) => {
    _mode.value = e.target.value
  }

  const { handleSearch } = useProTableRequest(
    props,
    page,
    loading,
    _dataSource,
    () => onlyMessage(contextLocale.value.pagination?.lastPage || '', 'error'),
    (error) => emit('requestError', error)
  )

  const onPageChange = (_page: number, size: number) => {
    handleSearch({
      ...props.params,
      pageSize: size,
      pageIndex: page.pageSize === size ? (_page ? _page - 1 : 0) : 0
    })
  }
  const onClose = () => {
    if (props.rowSelection) {
      props.rowSelection.onChange?.([], [])
      props.rowSelection.onSelectNone?.()
    } else if (_rowSelection?.value) {
      _rowSelection.value?.onSelectNone?.()
    }
  }
  /**
   * 刷新数据
   * @param _params
   */
  const reload = (_params?: Record<string, any>) => {
    handleSearch({
      ...props.params,
      ..._params,
      pageSize: page.pageSize || 12, // 刷新页面不改变分页情况
      pageIndex: page.pageIndex || 0
    })
  }

  const _gridColumns = computed(() => {
    if (props.gridColumns?.length) {
      const arr = [...props.gridColumns]
      const lastValue = arr.slice(-1)?.[0]
      if (arr?.length < 4) {
        while (arr.length < 4) {
          arr.push(lastValue)
        }
        return arr
      } else {
        return props.gridColumns.slice(0, 4)
      }
    } else {
      return [1, 2, 3, 4]
    }
  })

  // 监听宽度，计算显示卡片个数
  const windowChange = () => {
    const ele = container.value
    if (ele) {
      const styles = window.getComputedStyle(ele)
      const width = parseFloat(styles.width)
      if (width <= 992) {
        column.value = _gridColumns.value?.[0] || 1
      } else if (width > 992 && width <= 1440) {
        column.value = _gridColumns.value?.[1] || 2
      } else if (width > 1440 && width <= 1600) {
        column.value = _gridColumns.value?.[2] || 3
      } else if (width > 1600) {
        column.value = _gridColumns.value?.[3] || 4
      }
    }
  }

  watch(
    () => props.params,
    (newValue) => {
      handleSearch({
        ...(newValue || {}),
        pageSize: page.pageSize || 12,
        pageIndex: 0
      })
    },
    { deep: true, immediate: true }
  )

  watch(
    () => props.modeValue,
    (newValue) => {
      if (newValue) {
        _mode.value = props.mode ?? newValue
      }
    },
    { immediate: true }
  )

  watch(
    () => props.dataSource,
    (newVal) => {
      if (Array.isArray(newVal) || !props.request) {
        handleSearch(props.params)
      }
    },
    { deep: true, immediate: true }
  )

  onMounted(() => {
    windowChange() // 初始化

    window.addEventListener('resize', windowChange)
  })

  onUnmounted(() => {
    window.removeEventListener('resize', windowChange)
  })

  return {
    container,
    hashId,
    _mode,
    _dataSource,
    _rowSelection,
    column,
    effectiveLoading,
    showSkeleton,
    showAlert,
    showPagination,
    myPagination,
    page,
    extraSlots,
    onCheck,
    onClose,
    onPageChange,
    reload
  }
}
