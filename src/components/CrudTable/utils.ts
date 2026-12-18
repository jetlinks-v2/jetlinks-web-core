import type { PropType } from 'vue'

export type CrudRow = Record<string, unknown>
type ActionValue<T> = T | ((row: CrudRow) => T)
export interface CrudAction {
  key: string
  text?: string
  icon?: ActionValue<string>
  show?: ActionValue<boolean>
  disabled?: ActionValue<boolean>
  hasPermission?: string | boolean
  tooltip?: { title: ActionValue<string> }
  onClick?: (row: CrudRow, event: MouseEvent) => void
  popConfirm?: { title: ActionValue<string>; onConfirm?: (row: CrudRow, event?: MouseEvent) => unknown }
}

export const crudTableProps = {
    rowKey: {
        type: [String, Function],
        default: 'id',
    },
    target: {
        type: String,
        default: undefined
    },
    columns: {
        type: Array,
        default: () => []
    },
    request: {
        type: Function,
        default: undefined
    },
    defaultParams: {
        type: Object,
        default: () => ({})
    },
    permission: {
        type: String
    },
    modeValue: {
        type: String,
        default: 'CARD'
    },
    mode: {
        type: String,
        default: undefined
    },
    actions: {
        type: Array as PropType<CrudAction[]>,
        default: () => []
    },
    gridColumns: {
        type: Array,
        default: () => [4]
    },
    schema: {
        type: Array,
        default: () => []
    },
    contentList: {
        type: Function
    },
    updateRequest: {
        type: Function,
        default: undefined
    },
    handleRequestData: {
        type: Function,
        default: undefined
    },
    deleteRequest: {
        type: Function,
        default: undefined
    },
    statusText: {
        type: [Function, String],
        default: undefined
    },
    status: {
        type: [Function, String],
        default: undefined
    },
    imgUrl: {
        type: [Function, String],
        default: undefined
    },
    statusNames: {
        type: Object,
        default: () => ({'default': 'default'})
    },
    showView: {
        type: Boolean,
        default: true
    },
    showEdit: {
        type: Boolean,
        default: true
    },
    showDelete: {
        type: Boolean,
        default: true
    },
    showAdd: {
        type: Boolean,
        default: true
    },
    showSelect: {
        type: Boolean,
        default: false
    },
}

// 兼容旧模块的深导入，动作求值不依赖 CRUD 权限或表格状态。
export { handleFuncValue } from '../../utils/action-value'
