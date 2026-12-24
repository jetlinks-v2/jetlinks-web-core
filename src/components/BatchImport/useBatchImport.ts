import { onScopeDispose, reactive, ref } from 'vue'
import type { UploadChangeParam, UploadFile, UploadProps } from 'ant-design-vue'
import type { Observable, Subscription } from 'rxjs'
import { useI18n } from 'vue-i18n'
import { downloadBlob } from '../../utils/shared/document'
import { onlyMessage } from '../../utils/shared/feedback'
import { getUploadHeaders } from '../../utils/request-context'
import { FileStaticPath, getFileDownloadUrl } from '../../services/file-address'

interface UploadResponse {
  code?: string
  result?: { accessUrl?: string; resource?: string }
}
interface Progress {
  success: boolean
  result?: { total?: number }
  detailFile?: string
}
export interface BatchImportProps {
  message?: string
  width?: number | string
  templateName?: string
  request?: (url: string) => Observable<Progress>
  downloadUrlBuilder?: (type: 'csv' | 'xlsx') => Promise<BlobPart>
  beforeUpload?: UploadProps['beforeUpload']
}

/** 上传完成才订阅导入进度。错误和卸载都释放订阅，只有正常完成发送 save。 */
export function useBatchImport(props: BatchImportProps, saved: () => void) {
  const { t } = useI18n()
  const value = ref<UploadFile[]>([])
  const started = ref(false)
  const templateLoading = ref(false)
  const result = reactive({ loading: false, failed: false, failureMessage: '', success: 0, error: 0, errMessage: '' })
  let subscription: Subscription | undefined
  onScopeDispose(() => subscription?.unsubscribe())

  function fail(messageKey = 'BatchImport.index.requestFailed') {
    result.loading = false
    result.failed = true
    result.failureMessage = t(messageKey)
  }

  function uploadChange({ file }: UploadChangeParam<UploadFile<UploadResponse>>) {
    const { status, response } = file
    if (status !== 'uploading' && status !== 'done' && status !== 'error') return
    subscription?.unsubscribe()
    started.value = true
    Object.assign(result, { loading: true, failed: false, failureMessage: '', success: 0, error: 0, errMessage: '' })
    if (status === 'uploading') return

    // 上传接口可能返回 HTTP 成功但业务失败，缺少文件地址时不能启动导入。
    const accessUrl = response?.result?.accessUrl
    if (status === 'error' || !accessUrl) {
      return fail(response?.code === 'out_of_quota' && response?.result?.resource === 'file'
        ? 'BatchImport.index.fileQuotaExceeded'
        : 'Upload.index.805902-1')
    }
    if (!props.request) {
      result.loading = false
      return
    }
    try {
      subscription = props.request(accessUrl).subscribe({
        next(data) {
          const total = data.result?.total
          if (data.success) result.success = total ?? result.success
          else if (data.detailFile) result.errMessage = data.detailFile
          else result.error = total || result.error + 1
        },
        error: () => fail(),
        complete() {
          result.loading = false
          saved()
        }
      })
    } catch {
      fail()
    }
  }

  const beforeUpload: NonNullable<UploadProps['beforeUpload']> = (file, files) => {
    if (props.beforeUpload) return props.beforeUpload(file, files)
    const valid = ['text/csv', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'].includes(file.type)
    if (!valid) onlyMessage(t('BatchImport.index.250528-13'), 'warning')
    return valid
  }
  async function downTemplate(type: 'csv' | 'xlsx') {
    if (!props.downloadUrlBuilder) return
    templateLoading.value = true
    try {
      const data = await props.downloadUrlBuilder(type)
      if (data) downloadBlob(data, props.templateName || t('BatchImport.template'), type)
    } finally {
      templateLoading.value = false
    }
  }
  return {
    value,
    result,
    started,
    templateLoading,
    uploadChange,
    beforeUpload,
    downTemplate,
    downError: () => window.open(getFileDownloadUrl(result.errMessage)),
    getUploadHeaders,
    FileStaticPath
  }
}
