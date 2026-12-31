import { computed, type ExtractPropTypes, type Slots } from 'vue'
import { get, omit } from 'lodash-es'
import { useTableInject } from './useTableInject'
import type { _contentProps } from '../setting'

type Props = Readonly<ExtractPropTypes<typeof _contentProps>> & { column: number }
type Row = NonNullable<Props['dataSource']>[number]
type Column = Props['columns'][number]

/** 普通表和树表共用列可见性、单元格插槽和空值规则。 */
export function useTableContent(props: Props, slots: Slots) {
  const injected = useTableInject()
  const rows = computed(() => props.dataSource ?? [])
  const columns = computed(() => props.columns.filter((column) => !column.hideInTable))
  const forwardedSlots = computed(() => omit(slots, ['emptyText', 'bodyCell']))
  const gridTemplateColumns = computed(() => 'repeat(' + props.column + ', 1fr)')
  const tableBindings = computed(() => {
    const bindings = omit(props, ['loading', 'skeleton', 'skeletonRows'])
    const scroll = props.scroll && typeof props.scroll === 'object' ? props.scroll : {}
    if (!rows.value.length) {
      // 空态移除撑满容器的默认滚动，保留宽表表头和显式高度约束。
      const { x, y } = scroll
      const emptyScroll = {
        ...(x && x !== true && x !== '100%' ? { x } : {}),
        ...(y && y !== '100%' ? { y } : {})
      }
      return {
        ...bindings,
        scroll: emptyScroll.x || emptyScroll.y ? emptyScroll : undefined,
        ...(props.type === 'TREE' ? {} : { pagination: false as const, class: { 'j-table-scroll': !scroll.y } })
      }
    }
    if (props.type === 'TREE') {
      return { ...bindings, scroll: { ...scroll, x: scroll.x || undefined, y: scroll.y || undefined } }
    }
    const x = !props.scroll || scroll.x === false ? undefined : scroll.x || '100%'
    const y = !props.scroll || scroll.y === false ? undefined : scroll.y || '100%'
    return { ...bindings, scroll: { x, y }, pagination: false as const, class: { 'j-table-scroll': !scroll.y } }
  })
  const selection = computed(() => props.rowSelection || injected?.value)
  const count = computed(() => selection.value?.selectedRowKeys?.length ?? 0)
  const indeterminate = computed(() => count.value > 0 && count.value < rows.value.length)
  const checkedAll = computed(() => count.value > 0 && count.value === rows.value.length)
  function rowId(row: Row) {
    return typeof props.rowKey === 'function' ? props.rowKey(row) : row[props.rowKey]
  }
  function onClick(item: Row, event: MouseEvent) {
    const target = injected?.value
    const selected = target?.selectedRowKeys?.includes(rowId(item))
    target?.onSelect?.(item, !selected, rows.value, event)
  }
  function handleCheckedAllChange(event: { target: { checked?: boolean } }) {
    selection.value?.onSelectAll?.(!!event.target.checked, rows.value, rows.value)
  }
  function hasCellSlot(column: Column) {
    return column.scopedSlots && !!slots[String(column.key || column.dataIndex)]
  }
  function cellText(record: Row, column: Column) {
    const value = get(record, column.dataIndex ?? column.key ?? '')
    return value == null || value === '' ? column.columnEmpty || props.columnEmpty : value
  }
  return {
    rows,
    columns,
    forwardedSlots,
    tableBindings,
    selection,
    indeterminate,
    checkedAll,
    gridTemplateColumns,
    rowId,
    onClick,
    handleCheckedAllChange,
    cellText,
    hasCellSlot
  }
}
