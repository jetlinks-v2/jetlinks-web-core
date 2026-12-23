<template>
  <div class="upload-file-container">
    <a-upload
      :file-list="displayFiles"
      name="file"
      :accept="accept"
      :type="drag ? 'drag' : 'select'"
      :maxCount="maxCount"
      :custom-request="customRequest || uploadCustomRequest"
      @change="handleChange"
      @remove="handleRemove"
      :listType="listType"
      :beforeUpload="handleBeforeUpload"
      :onPreview="listType === 'picture-card' ? handlePreview : undefined"
      @download="handleDownload"
      :multiple="multiple"
      :disabled="disabled"
    >
      <template #itemRender="{ originNode, file, actions }">
        <div class="upload-file-item" :class="{ 'upload-file-item-card': listType === 'picture-card' }">
          <component :is="originNode" />
          <a-button
            v-if="canDownload(file)"
            class="upload-file-download"
            :type="listType === 'picture-card' ? 'default' : 'text'"
            size="small"
            :loading="isDownloading(file)"
            :title="$t('Upload.File.download')"
            :aria-label="$t('Upload.File.download')"
            @click="actions.download"
          ><AIcon type="DownloadOutlined" /></a-button>
        </div>
      </template>
      <slot>
        <template v-if="drag">
          <p class="ant-upload-drag-icon"><AIcon type="InboxOutlined" /></p>
          <p class="ant-upload-text">{{ btnText || $t('Upload.File.dropPlaceholder') }}</p>
          <p v-if="accept" class="ant-upload-hint">{{ accept }}</p>
        </template>
        <template v-else-if="listType === 'text'">
          <a-button>
            <AIcon type="UploadOutlined" />
            {{ btnText }}
          </a-button>
        </template>
        <template v-else-if="listType === 'picture-card'">
          <div v-if="fileList.length < maxCount">
            <AIcon type="PlusOutlined" />
          </div>
        </template>
      </slot>
    </a-upload>
    <div
      v-if="listType === 'picture-card'"
      style="display: none"
    >
      <a-image-preview-group
        :preview="preview"
      >
        <a-image
          v-for="(item, index) in previewImage"
          :src="item.url || item.preview || item.thumbUrl"
          :key="item.uid"
          @click="handleImageClick(index)"
        />
      </a-image-preview-group>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { UploadChangeParam, UploadProps } from 'ant-design-vue'
import { computed, ref, watch, type PropType } from 'vue'
import { onlyMessage } from '@jetlinks-web/utils'
import { getFileReadUrl, getImageUrl } from '../../../services/file-address'
import { createFileUploadCustomRequest } from '../utils'
import { useI18n } from 'vue-i18n'
import { getFileDownloadUrl, getFileUploadResponse, useFileDownload } from './useFileDownload'

const { t: $t } = useI18n()
const { canDownload, isDownloading, handleDownload } = useFileDownload()

const props = defineProps({
  value: {
    type: [String, Array] as PropType<string | UploadProps['fileList']>,
    default: undefined
  },
  btnText: {
    type: String,
    default: ''
  },
  accept: {
    type: String,
    default: undefined
  },
  types: {
    type: Array as PropType<Array<string>>,
    default: []
  },
  size: {
    type: Number,
    default: 2
  },
  maxCount: {
    type: Number,
    default: 1
  },
  drag: {
    type: Boolean,
    default: false
  },
  multiple: {
    type: Boolean,
    default: true
  },
  beforeUpload: {
    type: Function as PropType<UploadProps['beforeUpload']>,
    default: undefined
  },
  customRequest: {
    type: Function as PropType<UploadProps['customRequest']>,
    default: undefined
  },
  listType: {
    type: String as PropType<'text' | 'picture' | 'picture-card'>,
    default: 'text'
  },
  disabled: {
    type: Boolean,
    default: false
  },
  publicAccess: {
    type: Boolean,
    default: false
  },
  isUpload: {
    type: Boolean,
    default: true
  }
})

const emit = defineEmits(['update:value', 'change', 'remove', 'uploadChange'])
const fileList = ref<NonNullable<UploadProps['fileList']>>([])
const loading = ref(false)
const uploadCustomRequest: UploadProps['customRequest'] = (options) =>
  createFileUploadCustomRequest(props.publicAccess)(options)
const visible = ref(false)
const currentPreviewIndex = ref(0)
const preview = computed(() => ({
  visible: visible.value, minScale: 0.1, current: currentPreviewIndex.value,
  onVisibleChange: (open: boolean) => { visible.value = open }
}))
type FileItem = NonNullable<UploadProps['fileList']>[number]

// Ant Upload 用同一个列表渲染缩略图和链接，并在 change 中带回这些对象。
// 仅展示副本使用当前 API，向表单发出事件时还原业务地址。
const displayFiles = computed(() => fileList.value.map(file => {
  const source = getFileDownloadUrl(file)
  return {
    ...file,
    url: source && getFileReadUrl(source),
    thumbUrl: file.thumbUrl && getFileReadUrl(file.thumbUrl)
  }
}))
const previewImage = computed(() => displayFiles.value.filter(file => file.url || file.preview || file.thumbUrl))

function originalFile(file: FileItem): FileItem {
  const original = fileList.value.find(item => item.uid === file.uid)
  return original ? { ...file, url: original.url, thumbUrl: original.thumbUrl } : file
}

function getBase64(file: File) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.readAsDataURL(file)
    reader.onload = () => resolve(reader.result)
    reader.onerror = (error) => reject(error)
  })
}

const handlePreview = async (file: FileItem) => {
  if (!file.url && !file.preview && file.originFileObj) {
    const original = fileList.value.find(item => item.uid === file.uid)
    if (original) original.preview = (await getBase64(file.originFileObj)) as string
  }
  const index = previewImage.value.findIndex(item => item.uid === file.uid)
  if (index < 0) return
  currentPreviewIndex.value = index
  visible.value = true
}

const handleChange = (event: UploadChangeParam) => {
  const info = { ...event, file: originalFile(event.file), fileList: event.fileList.map(originalFile) }
  fileList.value = info.fileList
  // change 保留仅完成时通知的契约，独立事件提供上传中和失败状态。
  emit('uploadChange', info)
  if (info.file.status === 'uploading') {
    loading.value = true
  }
  if (info.file.status === 'done') {
    loading.value = false
    const _id = getFileUploadResponse(info.file)?.result?.id
    emit('update:value', _id)
    emit('change', info)
  }
  if (info.file.status === 'error') {
    loading.value = false
    onlyMessage($t('Upload.index.805902-1'), 'error')
  }
  if (!info.file.status) {
    fileList.value = fileList.value.filter((item: any) => item.uid !== info.file.uid)
  }
}

const handleBeforeUpload: UploadProps['beforeUpload'] = (file, files) => {
  if (!props.isUpload) {
    emit('change', file)
    return false
  }

  let inType = true
  if (props.types?.length) {
    inType = props.types?.includes(file.type)
    if (file.type.includes('application')) {
      const type = file.type.split('/')[1]
      inType = props.types?.includes(type)
    }
  }

  const maxSize = props.size // 文件最大多少兆
  const isMaxSize = file.size / 1024 / 1024 < maxSize

  if (!inType) {
    onlyMessage($t('Upload.File.invalidType'), 'error')
    return false
  }

  if (!isMaxSize) {
    onlyMessage($t('Upload.File.maxSize', [maxSize]), 'error')
    return false
  }

  // 业务校验可返回 Upload.LIST_IGNORE，拒绝文件时保留原有文件列表。
  return props.beforeUpload?.(file, files)
}

const handleRemove = (file: FileItem) => {
  emit('remove', originalFile(file))
  emit('update:value')
}

const handleImageClick = (index: number) => {
  currentPreviewIndex.value = index
}

watch(
  () => props?.value,
  (newValue) => {
    if (Array.isArray(newValue)) {
      fileList.value = newValue.map(file => ({ ...file }))
    } else if (newValue) {
      // 上传后外层回写 ID 时保留原文件名及响应中的访问凭证。
      const uploaded = fileList.value.find(file => getFileUploadResponse(file)?.result?.id === newValue)
      const source = newValue.startsWith('localhost/') ? getImageUrl(newValue)
        : /^(?:https?:\/\/|\/|blob:|data:)/i.test(newValue) ? newValue : '/file/' + encodeURIComponent(newValue)
      fileList.value = [{ ...uploaded, uid: newValue, url: (uploaded && getFileDownloadUrl(uploaded)) || source, name: uploaded?.name || newValue, status: 'done' }]
    } else {
      fileList.value = []
    }
  },
  { immediate: true }
)
</script>

<style scoped>
.upload-file-item {
  display: flex;
  align-items: center;
}
.upload-file-item > :first-child {
  flex: 1;
  min-width: 0;
}
.upload-file-download {
  flex-shrink: 0;
  margin-top: var(--space-2);
}
.upload-file-item-card {
  position: relative;
  height: 100%;
}
.upload-file-item-card .upload-file-download {
  position: absolute;
  inset-block-start: 0;
  inset-inline-end: 0;
  z-index: 11;
  margin: 0;
}
.ant-upload-select-picture-card i {
  font-size: var(--fs-32);
  color: var(--ink-4);
}

.ant-upload-select-picture-card .ant-upload-text {
  margin-top: var(--space-2);
  color: var(--ink-3);
}</style>
