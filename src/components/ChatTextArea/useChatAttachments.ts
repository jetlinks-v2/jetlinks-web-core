import { ref, computed, watch, inject, onMounted, onBeforeUnmount } from 'vue'
import { pick, cloneDeep } from 'lodash-es'
import { onlyMessage } from '@jetlinks-web/utils'
import { handleSliceUploadFile, ConcurrencyControl } from '@jetlinks-web-core/utils'
import { fileShardingUpload } from '@jetlinks-web-core/api/comm'

interface FileWithUid extends File {
  uid?: string
}

interface IUploadFile {
  uid: string
  name: string
  type: string
  category: string
  percent: number
  url: string
  size: number
  status: 'active' | 'exception' | 'success'
}

export interface Props {
  isLoading?: boolean
  inputHeight?: number
  uploadCategories?: string[] // 上传文件类型
  textareaPlaceholder?: string
  disabledWithValueTextareaPlaceholder?: string // 禁止输入后有值显示
  originFiles?: FileWithUid[] // 待上传的文件
  uploadedFiles?: FileWithUid[] // 已上传的文件
  isClearAll?: boolean // 是否清空所有数据
  defaultInput?: string // 默认输入框输入的值
  isInputDisabled?: boolean // 输入框是否禁止输入
}

export interface Emits {
  (e: 'send', message: string, files: any[]): void
  (e: 'update:inputHeight', value: number): void
  (e: 'update:inputMessage', value: string): void
}

/** 管理文件队列、分片上传、粘贴和输入状态的生命周期。 */
export function useChatAttachments(
  props: Readonly<
    Props &
      Required<
        Pick<
          Props,
          | 'isLoading'
          | 'inputHeight'
          | 'originFiles'
          | 'uploadedFiles'
          | 'uploadCategories'
          | 'isClearAll'
          | 'defaultInput'
          | 'isInputDisabled'
          | 'disabledWithValueTextareaPlaceholder'
          | 'textareaPlaceholder'
        >
      >
  >,
  emit: Emits
) {
  const inputMessage = ref('')
  const isLoading = ref(false)
  const isDragOver = ref(false)
  const isUploadingFiles = ref(false)
  const uploadedFiles = ref<IUploadFile[]>([])

  const isOnlyImageUpload = computed(
    () => props.uploadCategories?.length === 1 && props.uploadCategories?.[0] === 'image'
  )

  const areaWrapperHeight = computed(() => {
    if (!uploadedFiles.value.length) {
      return 148
    }

    return isOnlyImageUpload.value ? 236 : 350
  })

  const textareaEditorPlaceholder = computed(() => {
    if (props.isInputDisabled && uploadedFiles.value.length) {
      return props.disabledWithValueTextareaPlaceholder
    }

    return props.textareaPlaceholder
  })

  const FileValidationRules: Record<
    string,
    {
      extensions: string[]
      maxSizeMB: number
      limitErrorMsg: string
    }
  > = {
    video: {
      extensions: ['.mp4', '.avi', '.mov', '.mkv', '.webm'],
      maxSizeMB: 200,
      limitErrorMsg: '视频类文件大小不能超过200M'
    },
    document: {
      extensions: ['.pdf', '.docx', '.txt', '.md'],
      maxSizeMB: 50,
      limitErrorMsg: '文档类文件大小不能超过50M'
    },
    image: {
      extensions: ['.jpg', '.jpeg', '.png', '.gif', '.webp'],
      maxSizeMB: 10,
      limitErrorMsg: '图片类文件大小不能超过10M'
    },
    audio: {
      extensions: ['.mp3', '.wav', '.flac', '.aac', '.ogg', '.m4a', '.wma', '.aiff', '.opus'],
      maxSizeMB: 100,
      limitErrorMsg: '音频类文件大小不能超过100M'
    }
  }

  const customUploadFileValidationRules = computed(() => {
    return props.uploadCategories.length
      ? pick(cloneDeep(FileValidationRules), props.uploadCategories)
      : cloneDeep(FileValidationRules)
  })

  const MAX_CONTROL = 6
  const uploadController = new ConcurrencyControl(MAX_CONTROL)

  const clearAllFiles = () => {
    uploadedFiles.value = []

    if (props.isClearAll) {
      handleInitReset()
    }
  }

  const removeFile = (index: number) => {
    uploadedFiles.value.splice(index, 1)
  }

  // 根据当前允许的文件类型生成错误消息
  const getSupportedFormats = () => {
    const rules = customUploadFileValidationRules.value as Record<
      string,
      { extensions: string[]; maxSizeMB: number; limitErrorMsg: string }
    >
    const allExtensions = Object.keys(rules).reduce((acc, category) => {
      return [...acc, ...rules[category].extensions]
    }, [] as string[])

    return allExtensions.join('、').replace(/\./g, '')
  }

  const handleDragOver = (e: DragEvent) => {
    if (props.isLoading) {
      return
    }
    e.preventDefault()
    isDragOver.value = true
  }

  const handleDragLeave = (e: DragEvent) => {
    if (props.isLoading) {
      return
    }
    e.preventDefault()
    isDragOver.value = false
  }

  const handleDrop = async (e: DragEvent) => {
    if (props.isLoading) {
      return false
    }

    e.preventDefault()
    isDragOver.value = false

    const files = e.dataTransfer?.files as unknown as FileWithUid[]
    await handleUploadFiles(files)
  }

  const handleUploadFiles = async (files: FileWithUid[]) => {
    if (!files || files.length === 0) {
      return false
    }

    const fileArray = Array.from(files)

    const uploadPromises = fileArray.map(async (file) => {
      const fileWithUid = file as FileWithUid

      if (!fileWithUid.uid) {
        fileWithUid.uid = Date.now().toString() + Math.random().toString(36).substr(2, 9)
      }

      const extension = '.' + file.name.split('.').pop()?.toLowerCase()

      // 检查文件扩展名
      if (!extension || extension === '.') {
        onlyMessage(`文件 ${file.name} 缺少有效的文件扩展名`, 'error')
        return false
      }

      // 检查是否已存在同名文件
      const existingFile = uploadedFiles.value.find((f) => f.name === file.name)
      if (existingFile) {
        onlyMessage(`文件 ${file.name} 已存在`, 'error')
        return false
      }

      // 检查文件类型是否支持
      const category =
        Object.keys(customUploadFileValidationRules.value).find((category) => {
          const rules = customUploadFileValidationRules.value as Record<
            string,
            { extensions: string[]; maxSizeMB: number; limitErrorMsg: string }
          >
          return rules[category]?.extensions.includes(extension)
        }) || ''

      if (!category) {
        const supportedFormats = getSupportedFormats()
        const errorMsg = `不支持的文件格式！仅允许上传：${supportedFormats}`
        onlyMessage(errorMsg, 'error')
        return false
      }

      // 检查文件大小
      const rules = customUploadFileValidationRules.value as Record<
        string,
        { extensions: string[]; maxSizeMB: number; limitErrorMsg: string }
      >
      const maxSizeBytes = rules[category].maxSizeMB * 1024 * 1024
      if (file.size > maxSizeBytes) {
        onlyMessage(rules[category].limitErrorMsg, 'error')
        return false
      }

      isUploadingFiles.value = true
      const rowFile: IUploadFile = {
        name: file.name.length > 64 ? file.name.substring(0, 64) : file.name,
        type: 'file',
        url: '',
        category,
        uid: fileWithUid.uid!,
        size: file.size,
        percent: 0,
        status: 'active'
      }

      // 添加到上传列表
      uploadedFiles.value.push(rowFile)

      const currentFileIndex = uploadedFiles.value.findIndex((item) => item.uid === file.uid)

      try {
        let uploadNum = 0
        const result = (await handleSliceUploadFile(file)) as any[]

        const uploadPromises = result.map((chunk) => {
          return uploadController.add(async () => {
            try {
              const fd = new FormData()
              fd.append('file', chunk.chunkFile as File, chunk.fileName)

              const uploadResult = await fileShardingUpload(
                `${chunk.fileHash}.${chunk.fileType}`,
                chunk.chunkOffset,
                chunk.fileSize,
                fd
              )
              uploadNum += 1

              // 更新进度
              if (uploadedFiles.value[currentFileIndex] && uploadedFiles.value[currentFileIndex].uid) {
                uploadedFiles.value[currentFileIndex].percent = Math.max(
                  0,
                  Math.min(100, (uploadNum / result.length) * 100)
                )
              }

              return uploadResult.result
            } catch (error) {
              onlyMessage(`文件 ${file.name} 处理失败`, 'error')
              throw error
            }
          })
        })

        // 等待所有切片上传完成
        const uploadResults = (await Promise.allSettled(uploadPromises)) as any[]
        const lastChunkRes = uploadResults.filter((item) => item.value?.accessUrl)

        if (lastChunkRes && lastChunkRes.length) {
          const value = lastChunkRes[0]?.value
          uploadedFiles.value[currentFileIndex].status = 'success'
          uploadedFiles.value[currentFileIndex].url = value.accessUrl
        }

        return true
      } catch (error) {
        onlyMessage(`文件 ${file.name} 处理失败`, 'error')
        // 上传失败时更新状态
        if (uploadedFiles.value[currentFileIndex]) {
          uploadedFiles.value[currentFileIndex].status = 'exception'
        }
        return false
      }
    })

    try {
      const results = await Promise.allSettled(uploadPromises)

      const failedCount = results.filter((result) => result.status === 'rejected').length
      if (failedCount > 0) {
        onlyMessage(`有${failedCount}个文件上传失败`, 'warning')
      }
      // 返回上传是否成功（至少有一个文件上传成功）
      return results.some((result) => result.status === 'fulfilled' && result.value === true)
    } catch (error) {
      return false
    } finally {
      isUploadingFiles.value = false
    }
  }

  watch(
    () => props.originFiles,
    async (newFiles) => {
      if (Array.isArray(newFiles) && newFiles.length) {
        await handleUploadFiles(newFiles)
      }
    },
    { deep: true }
  )

  watch(
    () => props.uploadedFiles,
    async (newFiles) => {
      if (Array.isArray(newFiles)) {
        uploadedFiles.value = newFiles as unknown as IUploadFile[]
      }
    },
    { deep: true }
  )

  watch(
    () => uploadedFiles.value.length,
    () => {
      emit('update:inputHeight', areaWrapperHeight.value)
    },
    { deep: true }
  )

  watch(
    () => props.defaultInput,
    (val) => {
      if (typeof val === 'string') {
        inputMessage.value = val
      }
    },
    { deep: true }
  )

  const handleInput = (event: Event) => {
    inputMessage.value = (event.target as HTMLTextAreaElement)?.value
  }

  const handleTextAreaKeydown = async (event: KeyboardEvent) => {
    if (event.key === 'Enter' || event.keyCode === 13) {
      if (event.ctrlKey || event.metaKey) {
        inputMessage.value += '\n'
        event.preventDefault()
      } else {
        await handleSendMessage()
        event.preventDefault()
      }
    }
  }

  const disabled = computed(() => {
    return !inputMessage.value && !uploadedFiles.value.length
  })

  const handleSendMessage = async (): Promise<void> => {
    if (isUploadingFiles.value) {
      onlyMessage('文件正在上传中，请稍候...', 'error')
      return
    }

    emit('send', inputMessage.value, uploadedFiles.value)

    setTimeout(() => {
      uploadedFiles.value = []
    }, 100)
  }

  // 重置所有数据
  const handleInitReset = () => {
    isLoading.value = false
    isDragOver.value = false
    inputMessage.value = ''
    uploadedFiles.value = []
  }

  const registerReset = inject<(fn?: () => void) => void>('CHAT_TEXT_AREA_RESET_REGISTER')

  onMounted(() => registerReset?.(handleInitReset))

  onBeforeUnmount(() => registerReset?.(undefined))

  return {
    inputMessage,
    isLoading,
    isDragOver,
    uploadedFiles,
    isOnlyImageUpload,
    areaWrapperHeight,
    textareaEditorPlaceholder,
    clearAllFiles,
    removeFile,
    handleDragOver,
    handleDragLeave,
    handleDrop,
    handleInput,
    handleTextAreaKeydown,
    disabled,
    handleSendMessage
  }
}
