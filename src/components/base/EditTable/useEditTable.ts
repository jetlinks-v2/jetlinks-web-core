import {
  FULL_SCREEN,
  RIGHT_MENU,
  TABLE_DATA_SOURCE,
  TABLE_ERROR,
  TABLE_GROUP_ACTIVE,
  TABLE_GROUP_ERROR,
  TABLE_GROUP_OPTIONS,
  TABLE_H_SCROLL,
  TABLE_OPEN_GROUP,
  TABLE_TOOL,
  TABLE_WRAPPER
} from './consts'
import { useGroup, useValidate } from './hooks'
import { useFormContext } from './context'
import { useFullscreen } from '@vueuse/core'
import { provide, ref, reactive, computed, watch } from 'vue'
import { findIndex, get, sortBy } from 'lodash-es'
import { useLocaleReceiver } from '../LocaleReciver'
import useEditTableStyle from './style'

import type { ColumnsType } from './utils'
import type { ExtractPropTypes } from 'vue'
import type { editTableProps } from './tableProps'

type TableEvent = 'editChange' | 'rightMenuClick' | 'groupDelete' | 'groupEdit' | 'scrollDown'
export function useEditTable(
  props: Readonly<ExtractPropTypes<typeof editTableProps>>,
  emit: (event: TableEvent, ...args: any[]) => void
) {
  const [contextLocale] = useLocaleReceiver('EditTable')
  const prefixCls = computed(() => 'jetlinks-edit-table')
  const [, hashId] = useEditTableStyle(prefixCls)
  const tableWrapper = ref()
  const virtualTableRef = ref()
  const horizontalScrollLeft = ref(0)

  // 使用 Map 管理字段，性能优于普通对象
  const fields = new Map<string, any>()
  const defaultGroupId = 'group_1'

  const fieldsErrMap = ref<Record<string, string>>({})
  const fieldsGroupError = ref<Record<string, any>>({})
  const sortData = reactive({
    key: undefined as string | undefined,
    order: undefined as 'asc' | 'desc' | undefined,
    orderKeys: [] as any[],
    dataIndex: undefined as string | undefined
  })

  const { groupActive, groupOptions, addGroup, removeGroup, updateGroupActive, updateGroupOptions } = useGroup(
    props.openGroup
  )

  // 处理数据源
  const _dataSource = computed(() => {
    const _options = new Map()

    const sortDataSource = sortData.key
      ? sortBy(props.dataSource, (val: any) => {
          if (!val.id) return 99999999
          const index = findIndex(sortData.orderKeys, (val2: any) => get(val, sortData.key!) === val2)
          return sortData.order === 'desc' ? index : ~index + 1
        })
      : props.dataSource

    sortDataSource.forEach((item: any, index: number) => {
      item.__dataIndex = index
      if (props.openGroup) {
        const _groupId = item.expands?.groupId
        if (!_groupId) {
          item.expands ??= {}
          item.expands.groupId = groupActive.value || defaultGroupId
          item.expands.groupName = groupActive.label || contextLocale.value.Group.one + '1'
        }

        const _optionsItem = _options.get(item.expands.groupId)

        if (!_optionsItem) {
          _options.set(item.expands.groupId, {
            value: item.expands?.groupId,
            label: item.expands?.groupName,
            effective: item.id ? 1 : 0,
            len: 1
          })
        } else {
          if (item.id) {
            _optionsItem.effective += 1
          }
          _optionsItem.len += 1
          _options.set(item.expands.groupId, _optionsItem)
        }

        item.__serial = _optionsItem?.len || 1
      } else {
        item.__serial = index + 1
      }
    })

    if (props.openGroup) {
      updateGroupOptions([..._options.values()])
    }

    return sortDataSource
  })

  // 按分组过滤的数据
  const bodyDataSource = computed(() => {
    if (props.openGroup) {
      return _dataSource.value.filter((item: any) => {
        return item.expands.groupId === groupActive.value
      })
    }
    return _dataSource.value
  })

  const scroll = computed(() => ({ y: props.height, x: props.scroll?.x }))

  const { isFullscreen, toggle } = useFullscreen(tableWrapper)

  const { rules, validateItem, validate, errorMap } = useValidate(_dataSource, props.columns, props.rowKey, {
    onError: (err: any) => {
      fieldsErrMap.value = {}
      fieldsGroupError.value = {}
      const errMap: Record<string, string> = {}

      err.forEach((item: any, errIndex: number) => {
        item.forEach((e: any, eIndex: number) => {
          const field = findField(e.__dataIndex, e.field)
          const _eventKey = field ? field.eventKey : `${e.__dataIndex}-${e.field}`

          if (field) {
            field.showErrorTip(e.message)
          }
          errMap[_eventKey] = e.message

          if (errIndex === 0 && eIndex === 0) {
            if (props.openGroup) {
              const expands = _dataSource.value[e.__dataIndex].expands
              updateGroupActive(expands.groupId, expands.groupName)
            }

            setTimeout(() => {
              scrollToByIndex(e.__serial - 1)
            }, 10)
          }
        })
      })

      fieldsErrMap.value = errMap
    },
    onSuccess: () => {
      fieldsErrMap.value = {}
    },
    onEdit: () => {
      emit('editChange', true)
    },
    validateRowKey: props.validateRowKey
  })

  // Provide context
  provide(TABLE_WRAPPER, tableWrapper)
  provide(FULL_SCREEN, isFullscreen)
  provide(RIGHT_MENU, {
    click: rightMenu,
    getPopupContainer: () => tableWrapper.value
  })
  provide(TABLE_ERROR, fieldsErrMap)
  provide(TABLE_GROUP_ERROR, fieldsGroupError)
  provide(TABLE_DATA_SOURCE, _dataSource)
  provide(TABLE_OPEN_GROUP, props.openGroup)
  provide(TABLE_TOOL, {
    scrollTo: (record: any) => {
      if (props.openGroup) {
        const expands = record.expands
        updateGroupActive(expands.groupId, expands.groupName)
      }

      setTimeout(() => {
        scrollToByIndex(record.__serial)
      }, 10)
    },
    selected: (keys: any[]) => {
      // VirtualTable 通过 rowSelection.selectedRowKeys 控制选中
    },
    order: (type: string, key: string, orderKeys: any[], dataIndex: string) => {
      sortData.key = key
      sortData.order = type as 'asc' | 'desc'
      sortData.orderKeys = orderKeys
      sortData.dataIndex = dataIndex
    },
    cleanOrder: () => {
      sortData.key = undefined
      sortData.order = undefined
      sortData.orderKeys = []
      sortData.dataIndex = undefined
    },
    sortData
  })
  provide(TABLE_GROUP_OPTIONS, groupOptions)
  provide(TABLE_GROUP_ACTIVE, groupActive)
  provide(TABLE_H_SCROLL, horizontalScrollLeft)

  const addField = (key: string, field: any) => {
    fields.set(key, field)
  }

  const removeField = (key: string) => {
    fields.delete(key)
  }

  function findField(index: number, name: string) {
    // 使用 Map 的迭代器，性能更好
    for (const field of fields.values()) {
      const { names } = field
      if (names[0] === index && names[1] === name) {
        return field
      }
    }
    return undefined
  }

  function removeFieldError(key: string) {
    delete fieldsErrMap.value[key]
  }

  function addFieldError(key: string, message: string) {
    fieldsErrMap.value[key] = message
  }

  const newColumns = computed(() => {
    const _columns: ColumnsType = []

    if (props.serial) {
      const serial = {
        dataIndex: '__serial',
        title: (props.serial as any).title || contextLocale.value.serial,
        customRender: (customData: any) => {
          const record = customData.record as Record<string, any>
          if ((props.serial as any)?.customRender) {
            return (props.serial as any)?.customRender(customData)
          }
          return record.__serial
        },
        width: (props.serial as any)?.width,
        fixed: 'left' as const
      }
      _columns.push(serial)
    }

    _columns.push(...props.columns)

    return _columns
  })

  function rightMenu(menuType: string, record: any, copyValue: any) {
    emit('rightMenuClick', menuType, record, copyValue)
  }

  const scrollToById = (key: string) => {
    const _index = _dataSource.value.findIndex((item: any) => item[props.rowKey] === key)
    scrollToByIndex(_index)
  }

  const scrollToByIndex = (index: number) => {
    // 通过 VirtualTable 暴露的方法滚动
    if (virtualTableRef.value) {
      virtualTableRef.value.scrollToIndex(index)
    }
  }

  const getTableWrapperRef = () => {
    return tableWrapper.value
  }

  const groupDelete = (id: string, index: number) => {
    removeGroup(index)
    Object.keys(fieldsErrMap.value).forEach((errorKey) => {
      const [idx] = errorKey.split('-')
      const dataSourceItem = _dataSource.value[parseInt(idx)]
      const groupId = dataSourceItem?.expands?.groupId
      if (groupId === id) {
        removeFieldError(errorKey)
        removeField(errorKey)
      }
    })
    emit('groupDelete', id)
  }

  const groupEdit = (record: any) => {
    emit('groupEdit', record)
  }

  const getGroupActive = () => {
    return groupActive.value
  }

  // 监听错误变化
  watch(
    () => fieldsErrMap.value,
    (errorMap) => {
      fieldsGroupError.value = {}

      if (props.openGroup) {
        const _errorObj = errorMap
        const groupErrorMap: Record<string, any[]> = {}

        Object.keys(_errorObj).forEach((errorKey) => {
          const [index] = errorKey.split('-')
          const dataSourceItem = _dataSource.value[parseInt(index)]
          const groupId = dataSourceItem?.expands?.groupId

          const groupError = groupErrorMap[groupId]

          const groupErrorItem = {
            [errorKey]: {
              message: _errorObj[errorKey],
              index,
              serial: dataSourceItem.__serial
            }
          }

          if (groupError) {
            groupError.push(groupErrorItem)
          } else {
            groupErrorMap[groupId] = [groupErrorItem]
          }
        })

        fieldsGroupError.value = groupErrorMap
      }
    },
    { deep: true }
  )

  useFormContext({
    dataSource: computed(() => props.dataSource),
    errorMap,
    rules,
    addField,
    removeField,
    removeFieldError,
    addFieldError,
    validateItem
  })

  return {
    hashId,
    tableWrapper,
    virtualTableRef,
    isFullscreen,
    toggle,
    bodyDataSource,
    newColumns,
    scroll,
    groupActive,
    groupOptions,
    addGroup,
    groupDelete,
    groupEdit,
    updateGroupActive,
    validate,
    scrollToById,
    scrollToByIndex,
    getTableWrapperRef,
    getGroupActive
  }
}
