import { onBeforeUnmount, ref, watch } from 'vue'
import { Upload, message, type UploadChangeParam, type UploadProps } from 'ant-design-vue'
import { uploadByRequest } from './utils'

type FileItem = NonNullable<UploadProps['fileList']>[number]
type UploadResponse = { result?: { accessUrl?: string }; success?: boolean }
const evidenceImageTypes = ['image/png', 'image/jpeg', 'image/webp']

/** 复用巡检与工单的图片证据上传，调用方根据未结束的上传数控制提交。 */
export function useImageEvidenceUpload(
  value: () => string[],
  change: (urls: string[]) => void,
  busy: (delta: number) => void,
  text: (key: string) => string,
) {
  const files = ref<FileItem[]>([])
  let active = true
  let pending = 0
  let failed = 0

  watch(value, urls => {
    // 表单只回写已上传地址，失败项需保留到用户移除。
    if (!pending && !failed) {
      files.value = urls.map((url, index) => ({
        uid: 'saved-' + index, name: String(index + 1), url, status: 'done',
      }))
    }
  }, { immediate: true })

  onBeforeUnmount(() => {
    active = false
    if (pending + failed) busy(-(pending + failed))
  })

  const beforeUpload: UploadProps['beforeUpload'] = file => {
    if (!evidenceImageTypes.includes(file.type) || file.size > 5 * 1024 * 1024) {
      message.error(text('imageFileLimit'))
      return Upload.LIST_IGNORE
    }
    return true
  }

  const customRequest: UploadProps['customRequest'] = options => {
    pending++
    busy(1)
    let settled = false
    const finish = () => {
      if (settled) return false
      settled = true
      pending--
      if (active) busy(-1)
      return active
    }
    const request = uploadByRequest({
      ...options,
      onSuccess: response => {
        if (!finish()) return
        const body = response as UploadResponse | undefined
        if (body?.success === false || !body?.result?.accessUrl) {
          options.onError?.(new Error(text('uploadFailed')))
          return
        }
        options.onSuccess?.(response)
      },
      onError: error => {
        if (finish()) options.onError?.(error)
      },
    })
    return {
      abort() {
        if (settled) return
        request.abort()
        finish()
      },
    }
  }

  function update(info: UploadChangeParam) {
    const nextFailed = info.fileList.filter(file => file.status === 'error').length
    busy(nextFailed - failed)
    failed = nextFailed
    files.value = info.fileList.map(file => ({ ...file, url: file.url || file.response?.result?.accessUrl }))
    change(files.value.flatMap(file => file.status === 'done' && file.url ? [file.url] : []))
  }

  return { files, beforeUpload, customRequest, update }
}
