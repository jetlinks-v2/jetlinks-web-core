import { tableProps } from 'ant-design-vue/es/table'
import { bodyProps } from './props'

export const editTableProps = {
  ...tableProps(),
  ...bodyProps(),
  searchColumns: {
    type: Array,
    default: undefined
  },
  serial: {
    type: [Object, Boolean],
    default: () => ({
      width: 70,
      title: ''
    })
  },
  validateRowKey: {
    type: Boolean,
    default: false
  },
  readonly: {
    type: Boolean,
    default: false
  }
}
