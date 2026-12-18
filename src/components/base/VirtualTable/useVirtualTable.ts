import { ref, computed, toRef } from 'vue'
import { useVirtualScroll } from './useVirtualScroll'
import { useTreeData, type FlattenedNode } from './useTreeData'
import { getOrCreateProxy } from './virtualRecord'
import { useScrollContainer } from './useScrollContainer'
import type { VirtualTableProps } from './Table'

/** 共享树表展开与可见行计算，开启虚拟滚动时只代理可见记录。 */
export function useVirtualTable(
  props: Readonly<VirtualTableProps>,
  emit: (event: 'expandedRowsChange' | 'expand', ...args: unknown[]) => void
) {
  const tableRef = ref()

  // 解析虚拟滚动配置
  const virtualConfig = computed(() => {
    if (!props.virtual) return null

    if (typeof props.virtual === 'boolean') {
      return props.virtual ? { itemHeight: 54, overscan: 5, threshold: 100 } : null
    }

    return {
      itemHeight: props.virtual.itemHeight || 54,
      overscan: props.virtual.overscan || 5,
      threshold: props.virtual.threshold || 100
    }
  })

  // 容器高度
  const containerHeight = computed(() => {
    if (!props.scroll?.y) return 0
    const y = props.scroll.y
    if (typeof y === 'number') return y
    const num = parseInt(String(y), 10)
    return isNaN(num) ? 0 : num
  })

  const childrenColumnName = computed(() => props.childrenColumnName || 'children')
  const rowKeyProp = computed(() => props.rowKey || 'key')

  // 判断是否为树形数据
  const isTreeData = computed(() => {
    const data = props.dataSource || []
    return data.some((item: any) => {
      const children = item[childrenColumnName.value]
      return children && Array.isArray(children) && children.length > 0
    })
  })

  // 树形数据处理
  const treeDataResult = useTreeData({
    data: toRef(props, 'dataSource') as any,
    childrenColumnName: childrenColumnName.value,
    rowKey: rowKeyProp.value,
    defaultExpandedRowKeys: props.defaultExpandedRowKeys as any,
    expandedRowKeys: props.expandedRowKeys ? (toRef(props, 'expandedRowKeys') as any) : undefined,
    defaultExpandAllRows: props.defaultExpandAllRows,
    onExpandedRowsChange: (keys) => emit('expandedRowsChange', keys)
  })

  const handleExpand = (node: FlattenedNode) => {
    treeDataResult.toggle(node.key)
    emit('expand', !node.expanded, node.record)
  }

  // 数据数量
  const itemCount = computed(() => {
    if (isTreeData.value) {
      return treeDataResult.flattenedData.value.length
    }
    return props.dataSource?.length || 0
  })

  // 判断是否启用虚拟滚动
  const shouldEnableVirtual = computed(() => {
    if (!virtualConfig.value) return false
    if (!props.scroll?.y) return false
    return itemCount.value >= virtualConfig.value.threshold
  })

  // 虚拟滚动 hook
  const virtualScroll = useVirtualScroll({
    itemCount,
    containerHeight,
    itemHeight: virtualConfig.value?.itemHeight || 54,
    overscan: virtualConfig.value?.overscan || 5,
    threshold: virtualConfig.value?.threshold || 100
  })

  const virtualDataSource = computed(() => {
    if (!shouldEnableVirtual.value) {
      return props.dataSource || []
    }

    const start = virtualScroll.startIndex.value
    const end = virtualScroll.endIndex.value

    if (isTreeData.value) {
      const flatData = treeDataResult.flattenedData.value
      const visibleNodes = flatData.slice(start, end)
      return visibleNodes.map((node) => getOrCreateProxy(node.record, node))
    }

    return (props.dataSource || []).slice(start, end)
  })

  const { scrollTo, scrollToIndex } = useScrollContainer(tableRef, shouldEnableVirtual, virtualScroll)
  return {
    tableRef,
    virtualScroll,
    virtualDataSource,
    isTreeData,
    shouldEnableVirtual,
    handleExpand,
    treeDataResult,
    scrollTo,
    scrollToIndex
  }
}
