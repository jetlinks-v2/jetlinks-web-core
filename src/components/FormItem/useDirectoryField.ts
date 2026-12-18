import { computed, onMounted, ref, watch } from 'vue'
import { useRequest } from '../../hooks/shared/useRequest'
import { useTabSaveSuccess } from '../../hooks/useTabSaveSuccess'
import { getDepartmentList_api, getRoleList } from '../../api/system/user'
import { queryPageNoPage } from '../../api/system/positions'

interface Resource {
  id: string
  name: string
  orgName?: string
  children?: Resource[]
  disabled?: boolean
}
interface RoleGroup {
  groupId: string
  groupName: string
  roles?: Resource[]
}
const providers = {
  org: {
    menu: 'system/Department',
    permission: 'system/Department:add',
    placeholder: 'components.EditUserDialog.939453-15',
    load: getDepartmentList_api
  },
  position: {
    menu: 'system/Positions',
    permission: 'system/Department:bind-position',
    placeholder: 'components.EditUserDialog.939453-32',
    load: queryPageNoPage
  },
  role: {
    menu: 'system/Role',
    permission: 'system/Role:add',
    placeholder: 'components.EditUserDialog.939453-13',
    load: getRoleList
  }
}
export type DirectoryKind = keyof typeof providers
export interface DirectoryProps {
  value?: string | string[]
  disabled?: boolean
  extraProps?: { multiple?: boolean; disabled?: boolean } & Record<string, unknown>
  extraData?: Resource[]
  disabledData?: string[]
  disabledShowTips?: string[]
  showAdd?: boolean
}

export function useDirectoryField(
  kind: DirectoryKind,
  props: DirectoryProps,
  emit: (event: 'change' | 'update:value', ...args: unknown[]) => void
) {
  const provider = providers[kind]
  const error = ref(false)
  const selected = ref(props.value)
  watch(
    () => props.value,
    (value) => {
      selected.value = value
    }
  )
  const failed = () => {
    error.value = true
  }
  const { data, reload, loading } = useRequest<unknown, (RoleGroup | Resource)[]>(provider.load, {
    defaultParams: {
      paging: false,
      sorts:
        kind === 'org'
          ? [
              { name: 'sortIndex', order: 'asc' },
              { name: 'name', order: 'asc' }
            ]
          : [{ name: 'createTime', order: 'desc' }]
    },
    defaultValue: [],
    immediate: kind === 'org',
    onError: failed,
    onWarn: failed,
    onSuccess: () => {
      error.value = false
    }
  })
  if (kind !== 'org') onMounted(reload)
  const { onOpen } = useTabSaveSuccess(provider.menu, {
    onSuccess(value: string) {
      const previous = selected.value ?? []
      selected.value = props.extraProps?.multiple ? [...previous, value] : value
      emit('update:value', selected.value)
      reload()
    }
  })

  // 重建索引时只使用这一轮结果。无权限读取的历史值保留名称且不可移除。
  const tree = computed(() => {
    const ids = new Set<string>()
    function node(item: Resource): Resource {
      ids.add(item.id)
      return {
        ...item,
        children: item.children?.map(node),
        disabled: !!(props.disabledData?.includes(item.id) || props.disabledShowTips?.includes(item.id))
      }
    }
    const rows = data.value.map((item) => {
      if ('groupId' in item)
        return { id: item.groupId, name: item.groupName, disabled: true, children: (item.roles ?? []).map(node) }
      return kind === 'position' ? { ...node(item), name: `${item.orgName}/${item.name}/` } : node(item)
    })
    const extra = (props.extraData ?? [])
      .filter((item) => !ids.has(item.id))
      .map((item) => ({
        ...item,
        disabled: true,
        name: kind === 'position' ? `${item.orgName}/${item.name}` : item.name
      }))
    return { nodes: [...rows, ...extra], hidden: new Set(extra.map((item) => item.id)) }
  })
  const bindings = computed(() => (kind === 'role' ? { disabled: props.disabled } : (props.extraProps ?? {})))
  function change(value: unknown, label: unknown, extra: unknown) {
    emit('update:value', selected.value)
    emit('change', value, label, extra)
  }
  return { bindings, provider, tree, selected, loading, error, reload, onOpen, change }
}
