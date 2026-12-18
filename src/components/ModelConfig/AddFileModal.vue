<template>
  <component
    :is="inline ? 'div' : Modal"
    v-bind="inline ? {} : {
      open, title: locale.addFile, width: 720, okText: locale.confirm, cancelText: locale.cancel,
      confirmLoading: confirming, cancelButtonProps: { disabled: confirming },
      maskClosable: !confirming, keyboard: !confirming,
    }"
    :class="{
      'add-file-modal--fixed-actions': inline && $slots['empty-content'],
      'add-file-modal--empty-editor': inline && form.createType === 'empty' && $slots['empty-content'],
    }"
    @ok="confirm"
    @cancel="cancel"
  >
    <a-form class="add-file-modal__form" layout="vertical" :disabled="confirming">
      <a-row :gutter="16">
        <a-col :span="isModelFilePath ? 8 : 10">
          <a-form-item :label="locale.filePath">
            <a-input
              v-if="fixedPathPrefix"
              v-model:value="pathAppend"
              :addon-before="`${fixedPathPrefix}/`"
              :placeholder="locale.appendPath"
            />
            <a-input
              v-else
              v-model:value="form.path"
              :placeholder="locale.rootDirectory"
              :disabled="pathReadonly"
            />
          </a-form-item>
        </a-col>
        <a-col v-if="isModelFilePath" :span="8">
          <a-form-item :label="locale.modelPurpose" required>
            <a-select
              v-model:value="modelPurpose"
              :options="modelPurposeOptions"
              style="width: 100%"
            />
          </a-form-item>
        </a-col>
        <a-col :span="isModelFilePath ? 8 : 14">
          <a-form-item required>
            <template #label>
              <span>{{ locale.fileOwner }}</span>
              <span class="add-file-modal__label-desc">{{ ownerDescription }}</span>
            </template>
            <a-auto-complete
              :key="`owner-${autocompleteResetKey}`"
              v-model:value="selectedOwnerInput"
              :options="ownerOptions"
              :placeholder="locale.selectFileOwner"
              :filter-option="filterFileOwnerOption"
              @select="keepSourceOwner = false"
              :disabled="confirming || form.createType === 'custom'"
              allow-clear
            />
          </a-form-item>
        </a-col>
      </a-row>
      <a-form-item v-if="!inline || !isModelFilePath" :class="{ 'add-file-modal__create-actions': $slots['create-actions'] }" required>
        <template #label>
          <span>{{ locale.createType }}</span>
          <span class="add-file-modal__label-desc">{{ createTypeDescription }}</span>
        </template>
        <a-radio-group :value="form.createType" @update:value="changeCreateType">
          <a-radio-button value="upload">{{ locale.uploadCreate }}</a-radio-button>
          <a-radio-button v-if="showBatchUpload" value="batch">
            {{ locale.batchUploadCreate }}
          </a-radio-button>
          <a-radio-button v-if="!isModelFilePath" value="extract">
            {{ locale.extractCreate }}
          </a-radio-button>
          <a-radio-button v-if="!isModelFilePath" value="empty">
            {{ locale.emptyCreate }}
          </a-radio-button>
          <a-radio-button v-if="showCustomCreate || customCreateAction" value="custom" :disabled="!!customCreateAction && confirming">
            <slot name="custom-create-option" />
          </a-radio-button>
        </a-radio-group>
        <slot name="create-actions" :disabled="confirming" />
      </a-form-item>
      <BatchFileUploadContent
        v-if="form.createType === 'batch'"
        ref="batchUploadRef"
        :path="form.path"
        :existing-files="existingFiles"
        :locale="locale"
        :disabled="confirming"
      />
      <template v-else>
        <slot
          v-if="form.createType === 'custom'"
          name="custom-create-content"
          :set-file-name="setFileName"
          :set-file-owner="setFileOwner"
        />
        <a-form-item v-if="form.createType === 'upload' || form.createType === 'extract'" :label="$slots['upload-actions'] ? locale.createType : locale.selectFile"
          :class="{ 'add-file-modal__upload-actions': $slots['upload-actions'] }" required>
          <a-upload
            v-model:file-list="uploadFiles"
            :open-file-dialog-on-click="!modelSource"
            :max-count="1"
            :before-upload="beforeUpload"
            @remove="removeFile"
          >
            <a-button :disabled="!!modelSource">
              <AIcon type="UploadOutlined" />
              {{ inline && isModelFilePath && $slots['upload-actions'] ? locale.uploadCreate : locale.selectFile }}
            </a-button>
          </a-upload>
          <slot name="upload-actions" :hasLocalFile="!!form.file" />
        </a-form-item>
        <a-form-item :label="locale.fileName" required>
          <a-input
            v-model:value="form.name"
            :placeholder="locale.pleaseEnterFileName"
            :addon-after="modelFileNameSuffix || undefined"
          />
        </a-form-item>
        <div v-if="form.createType === 'empty' && $slots['empty-content']" class="add-file-modal__empty-editor">
          <slot name="empty-content" :file-name="form.name" :disabled="confirming" />
        </div>
        <a-row v-if="isModelFilePath" :gutter="16">
          <a-col :span="8">
            <a-form-item :label="locale.businessType" required>
              <a-auto-complete
                :key="`business-${autocompleteResetKey}`"
                v-model:value="businessTypeInput"
                :options="businessTypeOptions"
                :filter-option="(_: string, option?: ModelFileOption) => filterModelFileOption(modelFileSearch.businessType, option)"
                @search="modelFileSearch.businessType = $event"
                @blur="modelFileSearch.businessType = ''"
                @dropdown-visible-change="!$event && (modelFileSearch.businessType = '')"
                :placeholder="locale.businessTypePlaceholder"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item :label="locale.modelBusiness" required>
              <a-auto-complete
                :key="`algorithm-${autocompleteResetKey}`"
                v-model:value="algorithmModelInput"
                :options="algorithmModelOptions"
                :filter-option="(_: string, option?: ModelFileOption) => filterModelFileOption(modelFileSearch.algorithmModel, option)"
                @search="modelFileSearch.algorithmModel = $event"
                @blur="modelFileSearch.algorithmModel = ''"
                @dropdown-visible-change="!$event && (modelFileSearch.algorithmModel = '')"
                :placeholder="locale.modelBusinessPlaceholder"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item :label="locale.modelFileFormat" required>
              <a-auto-complete
                :key="`format-${autocompleteResetKey}`"
                v-model:value="modelFileFormatInput"
                :options="modelFileFormatOptions"
                :filter-option="(_: string, option?: ModelFileOption) => filterModelFileOption(modelFileSearch.modelFileFormat, option)"
                @search="modelFileSearch.modelFileFormat = $event"
                @blur="modelFileSearch.modelFileFormat = ''"
                @dropdown-visible-change="!$event && (modelFileSearch.modelFileFormat = '')"
                :placeholder="locale.modelFileFormatPlaceholder"
              />
            </a-form-item>
          </a-col>
        </a-row>
      </template>
    </a-form>
    <a-space v-if="inline" class="add-file-modal__footer">
      <a-button v-if="!hideInlineCancel && (!isModelFilePath || showInlineModelCancel)" :disabled="confirming" @click="cancel">{{ locale.cancel }}</a-button>
      <a-button type="primary" :disabled="!canSubmitInline" :loading="confirming" @click="confirm">
        {{ locale.addFile }}
      </a-button>
    </a-space>
  </component>
</template>

<script setup lang="ts">
import type { PropType } from 'vue'
import { Modal, Upload } from 'ant-design-vue'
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
import BatchFileUploadContent from './BatchFileUploadContent.vue'
import type {
  BatchAddFilePayload,
  BatchFileStatusUpdate,
  BatchFileUploadItem,
  ExistingModelFile
} from './batchFileUpload'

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

interface ModelFileOption {
  label: string
  value: string
  rawValue: string
}

const props = defineProps({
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
    required: true
  }
})

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'confirm', payload: AddFilePayload): void
  (e: 'remove-model-source'): void
  (e: 'batch-confirm', payload: BatchAddFilePayload): void
}>()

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
  const option = options.find(item => item.value === value || item.label === value || item.rawValue === value || value.endsWith(`(${item.rawValue})`))
  return option?.rawValue || value
}

function filterModelFileOption(input: string, option?: ModelFileOption) {
  if (!input) return true
  const keyword = input.toLowerCase()
  return [option?.label, option?.rawValue].some(item => item?.toLowerCase().includes(keyword))
}

function filterFileOwnerOption(input: string, option?: { label?: string; value?: string }) {
  if (keepSourceOwner.value) return true
  const selectedOption = ownerOptions.value.find(item => item.value === selectedOwnerFormat.value)
  // 已选架构只用于回显，不能继续作为搜索词把下拉收窄为单个选项。
  if (selectedOption && (input === selectedOption.label || input === selectedOption.value)) return true
  const keyword = input.toLowerCase()
  return [option?.label, option?.value].some(item => item?.toLowerCase().includes(keyword))
}

const businessTypeOptions = computed(() => modelBusinessTypes.map(([value, key]) => createModelFileOption(props.locale[key], value)))
const algorithmModelOptions = computed(() => modelAlgorithms.map(([value, key]) => createModelFileOption(props.locale[key], value)))
const modelFileFormatOptions = modelFileFormats.map(value => createModelFileOption(`.${value}`, value))

const sourceOptionLabel = (value: string | undefined, options: ModelFileOption[]) =>
  options.find(item => item.rawValue === value)?.label || value || ''

const modelPurposeOptions = computed(() => [
  { label: props.locale.standardModel, value: 'standard' },
  { label: props.locale.targetInferenceModel, value: 'targetInference' }
])

// AutoComplete 选中后显示 label，真实文件名后缀仍使用 rawValue。
const businessType = computed(() => resolveModelFileOptionValue(businessTypeInput.value, businessTypeOptions.value))
const algorithmModel = computed(() => resolveModelFileOptionValue(algorithmModelInput.value, algorithmModelOptions.value))
const modelFileFormat = computed(() => resolveModelFileOptionValue(modelFileFormatInput.value, modelFileFormatOptions))

const changeCreateType = (type: CreateType) => {
  if (type === 'custom' && props.customCreateAction) {
    if (!confirming.value) props.customCreateAction()
    return
  }
  form.createType = type
}

watch(() => form.createType, (createType) => {
  if (createType !== 'upload' && createType !== 'extract') {
    clearUploadFile()
  }
  if (createType === 'custom') {
    selectedOwnerFormat.value = undefined
  }
})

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

watch(() => form.path, (path) => {
  if (!active.value || modelPurpose.value === 'targetInference') return
  // 模型文件只允许直接上传；切换路径时清理已隐藏的内置创建方式。
  if (checkModelFilePath(path) && (form.createType === 'empty' || form.createType === 'extract')) {
    form.createType = 'upload'
  }
  if (isTargetInferenceModelPath(path)) {
    modelPurpose.value = 'targetInference'
  }
})

watch(pathAppend, (append) => {
  if (!fixedPathPrefix.value) return
  const normalizedAppend = normalizeFilePath(append)
  form.path = normalizedAppend
    ? `${fixedPathPrefix.value}/${normalizedAppend}`
    : fixedPathPrefix.value
})

watch(() => props.showBatchUpload, (visible) => {
  if (!visible && form.createType === 'batch') {
    form.createType = 'upload'
  }
})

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
const pathReadonly = computed(() => modelPurpose.value === 'targetInference' || checkModelFilePath(props.selectedOwner))
const fixedPathPrefix = computed(() => {
  const selectedPath = normalizeFilePath(props.selectedOwner)
  return selectedPath && !checkModelFilePath(selectedPath) ? selectedPath : ''
})
const ownerOptions = computed(() => buildFileOwnerOptions(props.availableFormats, props.locale, isModelFilePath.value))

// AutoComplete 展示选项文案，提交状态始终保留文件归属的原始值。
const selectedOwnerInput = computed<string | undefined>({
  get: () => keepSourceOwner.value ? props.modelSource?.ownerLabel : ownerOptions.value
    .find(option => option.value === selectedOwnerFormat.value)?.label || selectedOwnerFormat.value,
  set: (value) => {
    if (keepSourceOwner.value && value === props.modelSource?.ownerLabel) return
    keepSourceOwner.value = false
    const option = ownerOptions.value.find(item => item.value === value || item.label === value)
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
  form.path = source?.path || (isTargetInferenceModelPath(selectedPath)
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
  modelFileFormatInput.value = sourceOptionLabel(source?.metadata?.modelFormat || source?.suffix.slice(1), modelFileFormatOptions)
  uploadFiles.value = source ? [{ uid: source.key, name: source.originalName, status: 'done' }] : []
}

watch(active, (open) => {
  if (open) resetForm()
}, { immediate: true })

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
  return [business, algorithm, fileFormat].filter(Boolean).map(item => item.startsWith('.') ? item : `.${item}`).join('')
})

const resolvedFileBase = computed(() => {
  if (!props.modelSource) return form.name
  const name = form.name.trim()
  const suffix = [props.modelSource.suffix, modelFileNameSuffix.value]
    .sort((a, b) => b.length - a.length)
    .find(value => value && name.toLowerCase().endsWith(value.toLowerCase()))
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

const canSubmitInline = computed(() => props.modelSource
  ? !!(resolvedFileBase.value && (keepSourceOwner.value || selectedOwnerFormat.value)
    && ((!props.modelSource.metadata && !businessType.value && !algorithmModel.value)
      || (businessType.value && algorithmModel.value && modelFileFormat.value)))
  : !!(selectedOwnerFormat.value
  && (form.createType === 'batch' ? batchUploadRef.value?.hasFiles : (form.name.trim() && (form.createType === 'empty' || form.file)))
  && (!isModelFilePath.value || (businessType.value.trim() && algorithmModel.value.trim() && modelFileFormat.value.trim()))
))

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
      done: finishConfirm,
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
</script>

<style scoped lang="less">
.add-file-modal--fixed-actions {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;

  .add-file-modal__form { flex: 1; min-height: 0; overflow: hidden auto; padding-inline: var(--space-2); }
  .add-file-modal__footer { flex: none; padding: var(--space-3) var(--space-2) 0; }
}
.add-file-modal--empty-editor {
  .add-file-modal__form { display: flex; flex-direction: column; }
  .add-file-modal__form > :not(.add-file-modal__empty-editor) { flex: none; }
  .add-file-modal__empty-editor { flex: 1; min-height: 4rem; }
}
.add-file-modal__create-actions :deep(.ant-form-item-control-input-content) {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}
.add-file-modal__upload-actions {
  margin-block-end: var(--space-3);

  :deep(.ant-form-item-control-input-content) {
    display: flex;
    align-items: flex-start;
    flex-wrap: wrap;
    column-gap: var(--space-2);
  }

  :deep(.ant-upload-wrapper) { display: contents; }
  :deep(.ant-upload-list) { flex-basis: 100%; min-width: 0; order: 1; }
  :deep(.ant-upload-list:empty) { display: none; }
}
.add-file-modal__label-desc {
  margin-left: 8px;
  color: var(--ink-4);
  font-size: var(--fs-12);
  font-weight: 400;
}
</style>
