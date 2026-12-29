import { onScopeDispose, ref, shallowRef } from 'vue'
import { fileUpload } from '../../api/comm'

type Cropper = { getCropBlob: (callback: (data: Blob) => void) => void }
interface CropEvents {
  complete: (result: Blob | string) => void
  processing?: (active: boolean) => void
  cancel: () => void
}

/** 两个裁剪入口共用上传、失败复位与取消隔离。仅本地裁剪时原样返回 Blob。 */
export function useCropUpload(openServer: () => boolean, events: CropEvents) {
  const cropper = shallowRef<Cropper>()
  const loading = ref(false)
  let version = 0
  onScopeDispose(() => {
    version++
  })

  function cancel() {
    version++
    loading.value = false
    events.processing?.(false)
    events.cancel()
  }

  function ok() {
    if (!cropper.value || loading.value) return
    const id = ++version
    events.processing?.(true)
    cropper.value.getCropBlob(async (data) => {
      if (version !== id) return
      if (!openServer()) return events.complete(data)
      const body = new FormData()
      const extMap: Record<string, string> = {
        'image/png': 'png',
        'image/jpeg': 'jpg',
        'image/webp': 'webp',
      }
      const ext = extMap[data.type] || 'jpg'
      body.append('file', data, `${Date.now()}.${ext}`)
      loading.value = true
      try {
        const response = await fileUpload(body)
        if (version !== id) return
        if (response.success) events.complete(response.result.accessUrl)
        else events.processing?.(false)
      } catch {
        // 请求层统一给出失败提示，弹窗恢复可重试状态。
        if (version === id) events.processing?.(false)
      } finally {
        if (version === id) loading.value = false
      }
    })
  }
  return { loading, cropper, cancel, ok }
}
