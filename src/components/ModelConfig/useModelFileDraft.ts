import type { PropType } from 'vue'
import { Upload } from 'ant-design-vue'
import { onlyMessage } from '@jetlinks-web/utils'
import {
  buildFileOwnerOptions,
  isModelFilePath as checkModelFilePath,
  isTargetInferenceModelPath,
  MODEL_FILE_PATH,
  normalizeFilePath,
  SHARED_OWNER_VALUE,
  TARGET_INFERENCE_MODEL_PATH,
  type FileOwnerFormatOption
} from './fileOwnerOptions'
import { modelAlgorithms, modelBusinessTypes, modelFileFormats } from './modelFileOptions'
import type {
  BatchAddFilePayload,
  BatchFileStatusUpdate,
  BatchFileUploadItem,
  ExistingModelFile
} from './batchFileUpload'
import { ref, reactive, computed, watch, type ExtractPropTypes } from 'vue'

type ModelPurpose = 'standard' | 'targetInference'

type CreateType = 'upload' | 'extract' | 'empty' | 'custom' | 'batch'

interface AddFilePayload {
  name: string
  path?: string
  format?: string[]
  createType: 'upload' | 'extract' | 'empty' | 'custom'
  file?: File
  suffix?: string
  done?: (success?: boolean) => void
}

export interface ModelFileOption {
  label: string
  value: string
  rawValue: string
}

export const modelFileDraftProps = {
  open: {
    type: Boolean,
    default: false
  },
  inline: Boolean,
  hideInlineCancel: Boolean,
  showInlineModelCancel: Boolean,
  customCreateAction: Function as PropType<() => void>,
  preserveDraft: Boolean,
  modelSource: Object as PropType<{
    key: string
    name: string
    suffix: string
    originalName: string
    format?: string[]
    path?: string
    ownerLabel: string
    metadata?: { businessType: string; algorithmModel: string; modelFormat: string }
  }>,
  availableFormats: {
    type: Array as PropType<FileOwnerFormatOption[]>,
    default: () => []
  },
  editableExtensions: {
    type: Array as PropType<string[]>,
    default: () => []
  },
  selectedOwner: {
    type: String,
    default: ''
  },
  defaultPathAppend: {
    type: String,
    default: ''
  },
  existingFiles: {
    type: Array as PropType<ExistingModelFile[]>,
    default: () => []
  },
  showBatchUpload: {
    type: Boolean,
    default: false
  },
  showCustomCreate: {
    type: Boolean,
    default: false
  },
  locale: {
    type: Object as PropType<Record<string, string>>,
    required: true as const
  }
}

export type ModelFileDraftEvents = {
  (e: 'update:open', value: boolean): void
  (e: 'confirm', payload: AddFilePayload): void
  (e: 'remove-model-source'): void
  (e: 'batch-confirm', payload: BatchAddFilePayload): void
}

/** 维护模型文件路径、来源和校验，确认后由调用方保存。 */
export function useModelFileDraft(
  props: Readonly<ExtractPropTypes<typeof modelFileDraftProps>>,
  emit: ModelFileDraftEvents
) {
  const form = reactive<{
    name: string
    path?: string
    format?: string[]
    createType: CreateType
    file?: File
  }>({
    name: '',
    path: '',
    createType: 'upload',
    format: []
  })
  const uploadFiles = ref<any[]>([])
  const autoFilledUploadName = ref('')
  const selectedOwnerFormat = ref<string>()
  const keepSourceOwner = ref(false)
  const modelPurpose = ref<ModelPurpose>('standard')
  const businessTypeInput = ref('')
  const algorithmModelInput = ref('')
  const modelFileFormatInput = ref('')
  const modelFileSearch = ref({ businessType: '', algorithmModel: '', modelFileFormat: '' })
  const confirming = ref(false)
  const active = computed(() => props.open || props.inline)
  const autocompleteResetKey = ref(0)
  const pathAppend = ref('')
  const batchUploadRef = ref<{
    hasFiles: boolean
    prepareForSave: () => BatchFileUploadItem[] | undefined
    updateStatus: (index: number, update: BatchFileStatusUpdate) => void
  }>()

  function createModelFileOption(label: string, rawValue: string): ModelFileOption {
    const displayLabel = label || rawValue
    return {
      label: displayLabel,
      value: displayLabel,
      rawValue
    }
  }

  function resolveModelFileOptionValue(input: string, options: ModelFileOption[]) {
    const value = input.trim()
    const option = options.find(
      (item) =>
        item.value === value || item.label === value || item.rawValue === value || value.endsWith(`(${item.rawValue})`)
    )
    return option?.rawValue || value
  }

  function filterModelFileOption(input: string, option?: ModelFileOption) {
    if (!input) return true
    const keyword = input.toLowerCase()
    return [option?.label, option?.rawValue].some((item) => item?.toLowerCase().includes(keyword))
  }

  function filterFileOwnerOption(input: string, option?: { label?: string; value?: string }) {
    if (keepSourceOwner.value) return true
    const selectedOption = ownerOptions.value.find((item) => item.value === selectedOwnerFormat.value)
    // 已选架构只用于回显，不能继续作为搜索词把下拉收窄为单个选项。
    if (selectedOption && (input === selectedOption.label || input === selectedOption.value)) return true
    const keyword = input.toLowerCase()
    return [option?.label, option?.value].some((item) => item?.toLowerCase().includes(keyword))
  }

  const businessTypeOptions = computed(() =>
    modelBusinessTypes.map(([value, key]) => createModelFileOption(props.locale[key], value))
  )
  const algorithmModelOptions = computed(() =>
    modelAlgorithms.map(([value, key]) => createModelFileOption(props.locale[key], value))
  )
  const modelFileFormatOptions = modelFileFormats.map((value) => createModelFileOption(`.${value}`, value))

  const sourceOptionLabel = (value: string | undefined, options: ModelFileOption[]) =>
    options.find((item) => item.rawValue === value)?.label || value || ''

  const modelPurposeOptions = computed(() => [
    { label: props.locale.standardModel, value: 'standard' },
    { label: props.locale.targetInferenceModel, value: 'targetInference' }
  ])

  // AutoComplete 选中后显示 label，真实文件名后缀仍使用 rawValue。
  const businessType = computed(() => resolveModelFileOptionValue(businessTypeInput.value, businessTypeOptions.value))
  const algorithmModel = computed(() =>
    resolveModelFileOptionValue(algorithmModelInput.value, algorithmModelOptions.value)
  )
  const modelFileFormat = computed(() =>
    resolveModelFileOptionValue(modelFileFormatInput.value, modelFileFormatOptions)
  )

  const changeCreateType = (type: CreateType) => {
    if (type === 'custom' && props.customCreateAction) {
      if (!confirming.value) props.customCreateAction()
      return
    }
    form.createType = type
  }

  watch(
    () => form.createType,
    (createType) => {
      if (createType !== 'upload' && createType !== 'extract') {
        clearUploadFile()
      }
      if (createType === 'custom') {
        selectedOwnerFormat.value = undefined
      }
    }
  )

  watch(modelPurpose, (purpose) => {
    if (!active.value) return
    if (purpose === 'targetInference') {
      form.path = isTargetInferenceModelPath(props.modelSource?.path)
        ? props.modelSource?.path
        : TARGET_INFERENCE_MODEL_PATH
      if (form.createType === 'empty' || form.createType === 'extract') {
        form.createType = 'upload'
      }
      return
    }
    if (isTargetInferenceModelPath(form.path)) {
      const selectedPath = normalizeFilePath(props.modelSource?.path || props.selectedOwner)
      form.path = isTargetInferenceModelPath(selectedPath) || !selectedPath ? MODEL_FILE_PATH : selectedPath
    }
  })

  watch(
    () => form.path,
    (path) => {
      if (!active.value || modelPurpose.value === 'targetInference') return
      // 模型文件只允许直接上传；切换路径时清理已隐藏的内置创建方式。
      if (checkModelFilePath(path) && (form.createType === 'empty' || form.createType === 'extract')) {
        form.createType = 'upload'
      }
      if (isTargetInferenceModelPath(path)) {
        modelPurpose.value = 'targetInference'
      }
    }
  )

  watch(pathAppend, (append) => {
    if (!fixedPathPrefix.value) return
    const normalizedAppend = normalizeFilePath(append)
    form.path = normalizedAppend ? `${fixedPathPrefix.value}/${normalizedAppend}` : fixedPathPrefix.value
  })

  watch(
    () => props.showBatchUpload,
    (visible) => {
      if (!visible && form.createType === 'batch') {
        form.createType = 'upload'
      }
    }
  )

  // 业务调用方通过插槽扩展创建方式，公共弹窗只提供文件名和文件归属回填能力。
  const setFileName = (name: string) => {
    form.name = name
    autoFilledUploadName.value = ''
  }

  const setFileOwner = (owner?: string) => {
    selectedOwnerFormat.value = owner || undefined
  }

  function trimModelFileUploadName(name: string) {
    const dotIndex = name.indexOf('.')
    return dotIndex > 0 ? name.slice(0, dotIndex) : name
  }

  function resolveUploadFileName(name: string) {
    return isModelFilePath.value ? trimModelFileUploadName(name) : name
  }

  function clearUploadFile() {
    form.file = undefined
    uploadFiles.value = []
    if (form.name === autoFilledUploadName.value) {
      form.name = ''
    }
    autoFilledUploadName.value = ''
  }

  const beforeUpload = (file: File) => {
    if (props.modelSource) return Upload.LIST_IGNORE
    const nextName = resolveUploadFileName(file.name)
    const shouldSyncName = !form.name || form.name === autoFilledUploadName.value
    form.file = file
    if (shouldSyncName) {
      form.name = nextName
      autoFilledUploadName.value = nextName
    } else {
      autoFilledUploadName.value = ''
    }
    return false
  }

  const removeFile = () => {
    if (props.modelSource) {
      if (!confirming.value) emit('remove-model-source')
      return false
    }
    clearUploadFile()
  }

  const isEditableFileName = (name: string) => {
    const ext = name.split('.').pop()?.toLowerCase()
    return !!ext && props.editableExtensions.includes(ext)
  }

  const isArchiveFileName = (name: string) => {
    const ext = name.split('.').pop()?.toLowerCase()
    return ext === 'zip' || ext === 'tar'
  }

  const normalizeModelFileFormat = (format: string) => {
    const value = format.trim()
    return value && !value.startsWith('.') ? `.${value}` : value
  }

  const isModelFilePath = computed(() => checkModelFilePath(form.path))
  const pathReadonly = computed(
    () => modelPurpose.value === 'targetInference' || checkModelFilePath(props.selectedOwner)
  )
  const fixedPathPrefix = computed(() => {
    const selectedPath = normalizeFilePath(props.selectedOwner)
    return selectedPath && !checkModelFilePath(selectedPath) ? selectedPath : ''
  })
  const ownerOptions = computed(() =>
    buildFileOwnerOptions(props.availableFormats, props.locale, isModelFilePath.value)
  )

  // AutoComplete 展示选项文案，提交状态始终保留文件归属的原始值。
  const selectedOwnerInput = computed<string | undefined>({
    get: () =>
      keepSourceOwner.value
        ? props.modelSource?.ownerLabel
        : ownerOptions.value.find((option) => option.value === selectedOwnerFormat.value)?.label ||
          selectedOwnerFormat.value,
    set: (value) => {
      if (keepSourceOwner.value && value === props.modelSource?.ownerLabel) return
      keepSourceOwner.value = false
      const option = ownerOptions.value.find((item) => item.value === value || item.label === value)
      selectedOwnerFormat.value = option?.value || value || undefined
    }
  })

  const resetForm = () => {
    autocompleteResetKey.value += 1
    modelFileSearch.value = { businessType: '', algorithmModel: '', modelFileFormat: '' }
    confirming.value = false
    const source = props.modelSource
    form.name = source?.name || ''
    modelPurpose.value = isTargetInferenceModelPath(source?.path) ? 'targetInference' : 'standard'
    const selectedPath = normalizeFilePath(props.selectedOwner)
    pathAppend.value = fixedPathPrefix.value ? normalizeFilePath(props.defaultPathAppend) : ''
    form.path =
      source?.path ||
      (isTargetInferenceModelPath(selectedPath)
        ? MODEL_FILE_PATH
        : [selectedPath, pathAppend.value].filter(Boolean).join('/'))
    keepSourceOwner.value = !!source
    selectedOwnerFormat.value = source?.format?.[0] || (isModelFilePath.value ? undefined : SHARED_OWNER_VALUE)
    form.createType = 'upload'
    form.format = []
    form.file = undefined
    autoFilledUploadName.value = ''
    businessTypeInput.value = sourceOptionLabel(source?.metadata?.businessType, businessTypeOptions.value)
    algorithmModelInput.value = sourceOptionLabel(source?.metadata?.algorithmModel, algorithmModelOptions.value)
    modelFileFormatInput.value = sourceOptionLabel(
      source?.metadata?.modelFormat || source?.suffix.slice(1),
      modelFileFormatOptions
    )
    uploadFiles.value = source ? [{ uid: source.key, name: source.originalName, status: 'done' }] : []
  }

  watch(
    active,
    (open) => {
      if (open) resetForm()
    },
    { immediate: true }
  )

  watch(() => props.modelSource?.key, resetForm)

  watch(isModelFilePath, (modelFilePath) => {
    if (!active.value) return
    if (modelFilePath && selectedOwnerFormat.value === SHARED_OWNER_VALUE) {
      selectedOwnerFormat.value = undefined
      return
    }
    if (!modelFilePath && !selectedOwnerFormat.value) {
      selectedOwnerFormat.value = SHARED_OWNER_VALUE
    }
  })

  const modelFileNameSuffix = computed(() => {
    if (!isModelFilePath.value) return ''
    // 两类模型文件均使用业务类型、算法模型、模型格式三段后缀。
    const business = businessType.value.trim()
    const algorithm = algorithmModel.value.trim()
    const fileFormat = normalizeModelFileFormat(modelFileFormat.value)
    return [business, algorithm, fileFormat]
      .filter(Boolean)
      .map((item) => (item.startsWith('.') ? item : `.${item}`))
      .join('')
  })

  const resolvedFileBase = computed(() => {
    if (!props.modelSource) return form.name
    const name = form.name.trim()
    const suffix = [props.modelSource.suffix, modelFileNameSuffix.value]
      .sort((a, b) => b.length - a.length)
      .find((value) => value && name.toLowerCase().endsWith(value.toLowerCase()))
    return suffix ? name.slice(0, -suffix.length).trimEnd() : name
  })

  const resolvedFileName = computed(() => resolvedFileBase.value + modelFileNameSuffix.value)

  const ownerDescription = computed(() => {
    if (form.createType === 'custom' || keepSourceOwner.value) return ''
    if (!selectedOwnerFormat.value) return props.locale.selectFileOwner
    return selectedOwnerFormat.value === SHARED_OWNER_VALUE
      ? props.locale.sharedFileOwnerDescription
      : props.locale.formatFileOwnerDescription
  })

  const createTypeDescription = computed(() => {
    const descriptionMap: Record<CreateType, string> = {
      upload: props.locale.uploadCreateDescription,
      extract: props.locale.extractCreateDescription,
      empty: props.locale.emptyCreateDescription,
      custom: '',
      batch: props.locale.batchUploadCreateDescription
    }
    return descriptionMap[form.createType]
  })

  const cancel = () => {
    if (confirming.value) return
    emit('update:open', false)
  }

  const canSubmitInline = computed(() =>
    props.modelSource
      ? !!(
          resolvedFileBase.value &&
          (keepSourceOwner.value || selectedOwnerFormat.value) &&
          ((!props.modelSource.metadata && !businessType.value && !algorithmModel.value) ||
            (businessType.value && algorithmModel.value && modelFileFormat.value))
        )
      : !!(
          selectedOwnerFormat.value &&
          (form.createType === 'batch'
            ? batchUploadRef.value?.hasFiles
            : form.name.trim() && (form.createType === 'empty' || form.file)) &&
          (!isModelFilePath.value ||
            (businessType.value.trim() && algorithmModel.value.trim() && modelFileFormat.value.trim()))
        )
  )

  const finishConfirm = (success = true) => {
    confirming.value = false
    if (!success) return
    if (props.preserveDraft && (props.inline || props.modelSource)) return
    if (!props.inline) emit('update:open', false)
    else resetForm()
  }

  const confirm = () => {
    if (confirming.value) return
    if (props.modelSource) {
      if (!canSubmitInline.value) return
      confirming.value = true
      emit('confirm', {
        name: resolvedFileName.value,
        path: form.path,
        format: keepSourceOwner.value ? props.modelSource.format : [selectedOwnerFormat.value!],
        suffix: modelFileNameSuffix.value,
        createType: 'upload',
        done: finishConfirm
      })
      return
    }
    if (form.createType === 'batch') {
      confirmBatchFiles()
      return
    }
    if (!form.name) {
      onlyMessage(props.locale.pleaseEnterFileName, 'warning')
      return
    }
    if (form.createType === 'empty' && !isEditableFileName(form.name)) {
      onlyMessage(props.locale.pleaseEnterEditableFileName, 'warning')
      return
    }
    if (form.createType === 'extract' && !isArchiveFileName(form.name)) {
      onlyMessage(props.locale.pleaseEnterArchiveFileName, 'warning')
      return
    }
    if (isModelFilePath.value && !businessType.value.trim()) {
      onlyMessage(props.locale.pleaseEnterBusinessType, 'warning')
      return
    }
    if (isModelFilePath.value && !algorithmModel.value.trim()) {
      onlyMessage(props.locale.pleaseEnterModelBusiness, 'warning')
      return
    }
    if (isModelFilePath.value && !modelFileFormat.value.trim()) {
      onlyMessage(props.locale.pleaseEnterModelFileFormat, 'warning')
      return
    }
    if (!selectedOwnerFormat.value) {
      onlyMessage(props.locale.selectFileOwner, 'warning')
      return
    }
    if ((form.createType === 'upload' || form.createType === 'extract') && !form.file) {
      onlyMessage(props.locale.pleaseSelectFile, 'warning')
      return
    }
    confirming.value = true
    emit('confirm', {
      name: resolvedFileName.value,
      path: form.path?.trim() || undefined,
      format: selectedOwnerFormat.value === SHARED_OWNER_VALUE ? [] : [selectedOwnerFormat.value],
      createType: form.createType,
      file: form.file,
      done: finishConfirm
    })
  }

  function confirmBatchFiles() {
    const files = batchUploadRef.value?.prepareForSave()
    if (!files?.length) {
      onlyMessage(props.locale.batchUploadEmpty, 'warning')
      return
    }
    if (!selectedOwnerFormat.value) {
      onlyMessage(props.locale.selectFileOwner, 'warning')
      return
    }

    confirming.value = true
    emit('batch-confirm', {
      path: form.path?.trim() || undefined,
      format: selectedOwnerFormat.value === SHARED_OWNER_VALUE ? [] : [selectedOwnerFormat.value],
      files,
      update: (index, update) => batchUploadRef.value?.updateStatus(index, update),
      done: finishConfirm
    })
  }

  return {
    form,
    uploadFiles,
    keepSourceOwner,
    modelPurpose,
    businessTypeInput,
    algorithmModelInput,
    modelFileFormatInput,
    modelFileSearch,
    confirming,
    autocompleteResetKey,
    pathAppend,
    batchUploadRef,
    filterModelFileOption,
    filterFileOwnerOption,
    businessTypeOptions,
    algorithmModelOptions,
    modelFileFormatOptions,
    modelPurposeOptions,
    changeCreateType,
    setFileName,
    setFileOwner,
    beforeUpload,
    removeFile,
    isModelFilePath,
    pathReadonly,
    fixedPathPrefix,
    ownerOptions,
    selectedOwnerInput,
    modelFileNameSuffix,
    ownerDescription,
    createTypeDescription,
    cancel,
    canSubmitInline,
    confirm
  }
}
