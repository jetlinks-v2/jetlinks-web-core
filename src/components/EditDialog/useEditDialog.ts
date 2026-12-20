import { ref, shallowRef } from 'vue'

type Values = Record<string, unknown>
export interface EditDialogProps {
  title?: string
  layout?: string
  schema?: Values[]
  data?: Values
  request?: (params: Values) => Promise<{ success: boolean }>
  handleRequestData?: (values: Values, original: Values) => Values
}

/** 表单本身负责字段校验。只在提交成功后通知宿主刷新，失败保留草稿。 */
export function useEditDialog(props: EditDialogProps, emit: { (event: 'close'): void; (event: 'save'): void }) {
  const loading = ref(false)
  const formRef = shallowRef<{ onSave: () => Promise<Values | undefined> }>()
  async function onSave() {
    if (loading.value) return
    const values = await formRef.value?.onSave()
    if (!values || !props.request || loading.value) return
    const params = props.handleRequestData ? props.handleRequestData(values, props.data ?? {}) : values
    loading.value = true
    try {
      const response = await props.request(params)
      if (response.success) emit('save')
    } finally {
      loading.value = false
    }
  }
  return { loading, formRef, onSave, onClose: () => emit('close') }
}
