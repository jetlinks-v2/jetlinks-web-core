import type { PropType } from 'vue'
import type { JColumnsProps } from '../typing'

export const advancedSearchProps = {
  columns: {
    type: Array as PropType<JColumnsProps[]>,
    default: () => [],
    required: true
  },
  type: {
    type: String,
    default: 'advanced'
  },
  target: {
    type: String,
    default: '',
    required: true
  },
  request: {
    type: Function as PropType<(data: any, target: string) => Promise<any>>,
    default: undefined
  },
  historyRequest: {
    type: Function as PropType<(target: string) => Promise<any>>,
    default: undefined
  },
  deleteRequest: {
    type: Function as PropType<(target: string, id: string) => Promise<any>>,
    default: null
  },
  deleteKey: {
    type: String,
    default: 'key'
  },
  defaultValues: {
    type: Object,
    default: undefined
  },
  saveButton: {
    type: Boolean,
    default: true
  }
}
