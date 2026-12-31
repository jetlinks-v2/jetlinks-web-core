import { tableProps } from 'ant-design-vue/es/table/Table'
import { PropType } from 'vue'
import { TableProps } from 'ant-design-vue/es/table'
import { paginationProps } from 'ant-design-vue/es/pagination/Pagination'
import { omit } from 'lodash-es'
import type { ProTableQueryParams, ProTableRequest } from './hooks/useProTableRequest'

export const _headerProps = {
  mode: {
    type: String as PropType<'TABLE' | 'CARD' | undefined>, // TABLE , CARD
    default: undefined
  },
  modeValue: {
    // mode 为undefined时
    type: String as PropType<'TABLE' | 'CARD'>,
    default: 'TABLE'
  }
}
export const _alertProps = {
  alertShow: {
    type: Boolean,
    default: true
  },
  rowSelection: {
    type: Object as PropType<TableProps['rowSelection']>,
    default: () => undefined
  }
}
type Row = Record<string, any>
type Column = import('ant-design-vue/es/table').ColumnType<Row> & {
  hideInTable?: boolean
  scopedSlots?: boolean
  columnEmpty?: string
}
export const _contentProps = {
  columnEmpty: { type: String, default: '' },
  ...tableProps(),
  ..._headerProps,
  cardBodyClass: {
    type: String,
    default: ''
  },
  columns: {
    type: Array as PropType<Column[]>,
    default: () => []
  },
  dataSource: {
    type: Array as PropType<Row[]>,
    default: undefined
  },
  gridColumns: {
    type: Array as PropType<number[]>,
    default: () => [1, 2, 3, 4]
  },
  scroll: {
    type: [Object, Boolean] as PropType<false | { x?: string | number | boolean; y?: string | number | false }>,
    default: () => ({}) //  x: 1366
  },
  rowKey: {
    type: [String, Function] as PropType<string | ((record: Row) => string | number)>,
    default: 'id'
  },
  type: {
    type: String as PropType<'TREE' | 'PAGE'>, // TREE , PAGE
    default: 'PAGE'
  },
  height: {
    type: Number,
    default: 500
  }
}

export const _paginationProps = {
  ...omit(paginationProps(), ['onChange']),
  total: {
    type: Number,
    default: 0
  },
  pageSize: {
    type: Number,
    default: 12
  },
  pageIndex: {
    type: Number,
    default: 0
  },
  /**
   *  是否显示分页内容
   */
  isShowContent: {
    type: Boolean
  },
  /**
   * 总数loading状态
   */
  totalLoading: {
    type: Boolean,
    default: false
  },
  totalRequest: {
    type: Function as PropType<ProTableRequest<number>>,
    default: undefined
  }
}

export const proTableProps = {
  ..._contentProps,
  ..._alertProps,
  skeleton: {
    type: Boolean,
    default: true
  },
  skeletonRows: {
    type: Number,
    default: 6
  },
  bodyStyle: {
    type: Object,
    default: () => ({
      padding: '16px 24px 24px'
    })
  },
  request: {
    type: Function as PropType<ProTableRequest>,
    default: undefined
  },
  totalRequest: {
    type: Function as PropType<ProTableRequest<number>>,
    default: undefined
  },
  params: {
    type: Object as PropType<ProTableQueryParams>,
    default: () => ({})
  },
  type: {
    type: String as PropType<'TREE' | 'PAGE'>, // TREE , PAGE
    default: 'PAGE'
  },
  defaultParams: {
    type: Object as PropType<ProTableQueryParams>,
    default: () => ({})
  },
  noPagination: {
    type: Boolean,
    default: false
  },
  pagination: {
    type: Object as PropType<import('ant-design-vue').PaginationProps & { isShowContent?: boolean }>,
    default: () => ({})
  },
  columnEmpty: {
    type: String,
    default: ''
  },
  flush: {
    type: Boolean,
    default: false
  }
}
