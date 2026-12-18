import { computed, reactive, ref, shallowRef, useSlots, type ExtractPropTypes } from 'vue'
import { useI18n } from 'vue-i18n'
import { omit } from 'lodash-es'
import { useTableSelection } from '../base/ProTable/hooks/useTableSelection'
import type { ProTableQueryParams } from '../base/ProTable'
import type { crudTableProps, CrudAction, CrudRow } from './utils'

/** 保留旧表格动作顺序与权限后缀，具体查询、保存和删除由模块传入。 */
export function useCrudTable(
  props: Readonly<ExtractPropTypes<typeof crudTableProps>>,
  emit: (event: 'itemClick', data: CrudRow) => void
) {
  const { t } = useI18n()
  const params = ref<ProTableQueryParams>({})
  const tableRef = shallowRef<{ reload: () => void }>()
  const slots = useSlots()
  const current = reactive<{ visible: boolean; data: CrudRow }>({ visible: false, data: {} })
  const forwarded = computed(() => omit(slots, ['headerLeftRender', 'card', 'actions']))
  const { selectedRowKeys, selectedRows } = useTableSelection({ isCheck: computed(() => props.showSelect) })
  const reload = () => tableRef.value?.reload()
  const handleSearch = (query: ProTableQueryParams) => {
    params.value = query
  }
  const handleView = (data: CrudRow) => emit('itemClick', data)
  function handleAdd(data: CrudRow) {
    current.visible = true
    current.data = data
  }
  function onSave() {
    current.visible = false
    reload()
  }
  function action(key: string, text: string, icon: string): CrudAction {
    return { key, text, tooltip: { title: text }, icon, hasPermission: key === 'view' || props.permission + ':' + key }
  }
  const actions = computed(() => {
    const result: CrudAction[] = []
    if (props.showView)
      result.push({ ...action('view', t('CrudTable.index.150716-0'), 'EyeOutlined'), onClick: handleView })
    if (props.showEdit)
      result.push({ ...action('update', t('CrudTable.index.150716-2'), 'EditOutlined'), onClick: handleAdd })
    result.push(...props.actions)
    if (props.showDelete)
      result.push({
        ...action('delete', t('CrudTable.index.150716-3'), 'DeleteOutlined'),
        popConfirm: {
          title: t('CrudTable.index.150716-4'),
          async onConfirm(row) {
            if ((await props.deleteRequest?.(row.id))?.success) reload()
          }
        }
      })
    return result
  })
  return {
    params,
    tableRef,
    current,
    forwarded,
    actions,
    handleSearch,
    handleView,
    handleAdd,
    onSave,
    selectedRowKeys,
    exposed: { reload, selectedRowKeys, selectedRows }
  }
}
