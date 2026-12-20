import { defineComponent, computed } from 'vue'
import type { PropType, CSSProperties } from 'vue'
import { Table } from 'ant-design-vue'
import { tableProps } from 'ant-design-vue/es/table'
import type { TableProps } from 'ant-design-vue/es/table'
import { useVirtualTable } from './useVirtualTable'
import type { FlattenedNode } from './useTreeData'

export interface VirtualTableProps extends TableProps {
  /**
   * 虚拟滚动配置
   */
  virtual?:
    | boolean
    | {
        /**
         * 行高（固定或动态）
         * @default 54
         */
        itemHeight?: number | ((index: number) => number)
        /**
         * 预渲染行数
         * @default 5
         */
        overscan?: number
        /**
         * 启用阈值（数据量超过此值才启用虚拟滚动）
         * @default 100
         */
        threshold?: number
      }
}

import { SpacerRow } from './SpacerRow'
import { ExpandIcon } from './ExpandIcon'

/**
 * 虚拟滚动 Table 组件
 * 性能优化：
 * 1. 数据切片使用 computed 缓存，避免重复切片
 * 2. 使用 shallowRef 减少响应式开销
 * 3. 使用 passive 滚动事件监听
 * 4. rowKey 确保组件正确复用
 */
export default defineComponent({
  name: 'JVirtualTable',
  inheritAttrs: false,
  props: {
    ...tableProps(),
    virtual: {
      type: [Boolean, Object] as PropType<VirtualTableProps['virtual']>,
      default: false
    }
  },
  emits: ['expandedRowsChange', 'expand'],
  setup(props, { attrs, slots, expose, emit }) {
    const {
      tableRef,
      virtualScroll,
      virtualDataSource,
      isTreeData,
      shouldEnableVirtual,
      handleExpand,
      treeDataResult,
      scrollTo,
      scrollToIndex
    } = useVirtualTable(props, emit)

    // 缓存 columns 处理
    const processedColumns = computed(() => {
      if (!isTreeData.value || !shouldEnableVirtual.value) {
        return props.columns
      }

      const columns = props.columns
      if (!columns || columns.length === 0) return columns

      const indentSize = props.indentSize ?? 15

      return columns.map((col, colIndex) => {
        if (colIndex === 0) {
          const originalRender = col.customRender
          return {
            ...col,
            customRender: (renderProps: any) => {
              const { record, text } = renderProps
              const treeNode = record.__virtual_tree_node__ as FlattenedNode | undefined

              if (!treeNode) {
                if (originalRender) return originalRender(renderProps)
                return text
              }

              const { level, hasChildren, expanded } = treeNode
              const indentStyle: CSSProperties = {
                paddingLeft: `${level * indentSize}px`,
                display: 'inline-flex',
                alignItems: 'center'
              }

              const content = originalRender ? originalRender(renderProps) : text

              return (
                <span style={indentStyle}>
                  <ExpandIcon
                    expanded={expanded}
                    hasChildren={hasChildren}
                    onExpand={() => handleExpand(treeNode)}
                  />
                  <span>{content}</span>
                </span>
              )
            }
          }
        }
        return col
      })
    })

    // 缓存 components
    const virtualComponents = computed(() => {
      if (!shouldEnableVirtual.value) {
        return props.components
      }

      const { startIndex, endIndex, offsetY, totalHeight, getItemHeight } = virtualScroll
      const columns = processedColumns.value

      return {
        ...(props.components || {}),
        body: {
          wrapper: (bodyProps: any, { slots: bodySlots }: any) => {
            let accumulatedHeight = offsetY.value
            for (let i = startIndex.value; i < endIndex.value; i++) {
              accumulatedHeight += getItemHeight(i)
            }
            const bottomHeight = totalHeight.value - accumulatedHeight

            return (
              <tbody
                {...bodyProps}
                class="ant-table-tbody"
              >
                {offsetY.value > 0 && (
                  <SpacerRow
                    height={offsetY.value}
                    columns={columns?.length || 1}
                  />
                )}
                {bodySlots.default?.()}
                {bottomHeight > 0 && (
                  <SpacerRow
                    height={bottomHeight}
                    columns={columns?.length || 1}
                  />
                )}
              </tbody>
            )
          }
        }
      }
    })

    expose({
      scrollTo,
      scrollToIndex,
      expand: treeDataResult.expand,
      collapse: treeDataResult.collapse,
      toggle: treeDataResult.toggle,
      expandAll: treeDataResult.expandAll,
      collapseAll: treeDataResult.collapseAll,
      expandTo: treeDataResult.expandTo,
      isExpanded: treeDataResult.isExpanded
    })

    return () => {
      const tablePropsObj = {
        ...props,
        dataSource: virtualDataSource.value,
        columns: processedColumns.value,
        components: virtualComponents.value,
        ...(isTreeData.value && shouldEnableVirtual.value ? { childrenColumnName: '__disabled__' } : {})
      }

      return (
        <Table
          ref={tableRef}
          {...attrs}
          {...tablePropsObj}
          v-slots={slots}
        />
      )
    }
  }
})
