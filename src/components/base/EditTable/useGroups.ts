import { computed, onMounted, reactive, ref, watch, type Ref } from 'vue'
import { Modal, type FormInstance } from 'ant-design-vue'
import { randomNumber } from '../../../utils/shared/util'
import { isFullScreen } from './utils'
import { useTableGroupError, useTableWrapper } from './context'
import { useLocaleReceiver } from '../LocaleReciver'
import useEditTableStyle from './style'

type Key = string | number
export interface Group {
  value: Key
  label: string
  effective?: number
}
export interface GroupProps {
  options: Group[]
  activeKey?: Key
  readonly?: boolean
}
type GroupEvent = 'delete' | 'edit' | 'add' | 'change' | 'update:activeKey'

export function useGroups(props: GroupProps, emit: (event: GroupEvent, ...args: unknown[]) => void) {
  const [contextLocale] = useLocaleReceiver('EditTable')
  const myActiveKey = ref(props.activeKey)
  const visible = ref(false)
  const errorMap = useTableGroupError() as Ref<Record<Key, unknown>>
  const wrapper = useTableWrapper() as Ref<HTMLElement | undefined>
  const formRef = ref<FormInstance>()
  const formData = reactive({ label: '' })
  const [, hashId] = useEditTableStyle(computed(() => 'jetlinks-edit-table'))
  const popContainer = (node: HTMLElement) => wrapper.value || node
  const modalContainer = () => (isFullScreen() && wrapper.value) || document.body
  const onCancel = () => {
    visible.value = false
  }
  let index = 0

  function change(key?: Key) {
    const group = props.options.find((option) => option.value === key)
    if (!group) return
    myActiveKey.value = key
    emit('change', key, group.label)
    emit('update:activeKey', key)
  }
  function onAdd(_: unknown, action: string) {
    if (props.readonly || action !== 'add') return
    const prefix = contextLocale.value.Group.one
    const names = new Set(props.options.map((item) => item.label))
    while (names.has(prefix + ++index)) continue
    const label = prefix + index,
      value = 'group_' + randomNumber()
    myActiveKey.value = value
    emit('add', { label, value })
    emit('change', value, label)
    emit('update:activeKey', value)
  }
  async function onOk() {
    if (props.readonly || !formRef.value) return
    try {
      await formRef.value.validate()
    } catch {
      return
    }
    emit('edit', { value: myActiveKey.value, label: formData.label })
    emit('change', myActiveKey.value, formData.label)
    visible.value = false
  }
  function menuClick(event: { key: Key }, group: Group) {
    if (props.readonly) return
    if (event.key === 'edit') {
      formData.label = group.label
      visible.value = true
      return
    }
    Modal.confirm({
      title: contextLocale.value.Group.deleteMessage,
      onOk() {
        const i = props.options.findIndex((item) => item.value === group.value)
        if (i < 0) return
        const next = props.options[i + 1] ?? props.options[i - 1] ?? group
        myActiveKey.value = next.value
        emit('delete', group.value, i)
        emit('change', next.value, next.label)
      }
    })
  }
  onMounted(() => change(props.activeKey ?? props.options[0]?.value))
  watch(
    () => props.activeKey,
    (key) => {
      myActiveKey.value = key
    }
  )
  return {
    hashId,
    myActiveKey,
    onAdd,
    change,
    menuClick,
    visible,
    popContainer,
    modalContainer,
    errorMap,
    contextLocale,
    formRef,
    formData,
    onOk,
    onCancel
  }
}
