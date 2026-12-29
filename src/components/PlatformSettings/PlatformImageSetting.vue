<template>
  <div class="setting-image" :class="{ 'setting-image--background': kind === 'background' }">
    <FileUpload
      v-if="kind !== 'logo' && !disabled"
      :size="kind === 'ico' ? 1 : 4"
      :types="kind === 'background' ? ['image/jpeg', 'image/png'] : []"
      :disabled="busy || imageBusy"
      :accept="kind === 'ico' ? '.ico,image/x-icon,image/vnd.microsoft.icon' : 'image/jpeg,image/png'"
      :multiple="false"
      :max-count="1"
      :before-upload="kind === 'ico' ? checkIcon : undefined"
      :custom-request="kind === 'background' ? uploadByRequest : undefined"
      @upload-change="fileChanged"
    >
      <PlatformImageTrigger v-bind="triggerProps" :loading="fileUploading" :style="imageStyle" />
    </FileUpload>
    <ImageUpload
      v-else-if="!disabled"
      :value="value"
      :size="4"
      :types="logoImageTypes"
      :accept="logoImageAccept"
      :disabled="busy || imageBusy"
      :style="imageStyle"
      :border-style="{ border: 'none' }"
      :cropper-props="{ fixed: true, fixedNumber: [1, 1] }"
      @update:value="uploaded"
      @crop-visible-change="cropOpen = $event"
      @crop-interact-busy="processing = $event"
    >
      <template #content="{ loading }">
        <PlatformImageTrigger v-bind="triggerProps" :loading="loading || processing" :style="imageStyle" />
      </template>
    </ImageUpload>
    <img v-else-if="src" :src="src" :alt="t(`PlatformSettings.${kind === 'ico' ? 'icon' : kind}`)" :class="{ 'setting-image__background': kind === 'background' }" />
    <span v-else>{{ t('PlatformSettings.notConfigured') }}</span>
    <a-button v-if="failed" type="link" danger size="small" :disabled="busy" @click="uploaded(value)">{{ t('PlatformSettings.retry') }}</a-button>
  </div>
</template>
<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Upload, type UploadChangeParam, type UploadProps } from 'ant-design-vue'
import FileUpload from '../Upload/File/index.vue'
import ImageUpload from '../Upload/Image/ImageUpload.vue'
import { uploadByRequest } from '../Upload/utils'
import PlatformImageTrigger from './PlatformImageTrigger.vue'
import type { PlatformSettingsMode, PlatformSettingsSubmit } from './types'
const props = defineProps<{ kind: 'logo' | 'ico' | 'background'; value: string; src: string; mode: PlatformSettingsMode; busy?: boolean; disabled?: boolean; submit: PlatformSettingsSubmit }>()
const emit = defineEmits<{ change: [patch: Partial<Record<'logo' | 'ico' | 'background', string>>]; busyChange: [busy: boolean] }>()
const { t } = useI18n()
const failed = ref(false)
const cropOpen = ref(false)
const processing = ref(false)
const fileUploading = ref(false)
const imageBusy = computed(() => cropOpen.value || processing.value || fileUploading.value)
watch(imageBusy, value => emit('busyChange', value))
onBeforeUnmount(() => emit('busyChange', false))
const imageStyle = computed(() => ({ width: props.kind === 'background' ? '100%' : '3rem', height: props.kind === 'background' ? '100%' : '3rem', padding: 0 }))
const triggerProps = computed(() => ({
  src: props.src,
  label: t(`PlatformSettings.${props.kind === 'ico' ? 'icon' : props.kind}`),
  disabled: props.busy || imageBusy.value,
}))
const logoImageAccept = '.jpg,.png,.jfif,.pjp,.pjpeg,.jpeg,image/jpeg,image/png'
const logoImageTypes = ['image/jpeg', 'image/png', 'image/jpg', 'image/jfif', 'image/pjp', 'image/pjpeg']
const checkIcon: UploadProps['beforeUpload'] = file => /\.ico$/i.test(file.name) ? true : Upload.LIST_IGNORE
async function uploaded(value: string) {
  const patch = { [props.kind]: value }
  emit('change', patch)
  // 表单及区块编辑只更新图片草稿，统一保存时才写入配置。
  if (props.mode === 'form') return
  const result = await props.submit(patch)
  failed.value = !result.ok
}
function fileChanged(event: UploadChangeParam) {
  fileUploading.value = event.file.status === 'uploading'
  if (event.file.status === 'done') {
    const response = event.file.response as { success?: boolean; result?: { accessUrl?: string } } | undefined
    if (response?.success !== false && response?.result?.accessUrl) void uploaded(response.result.accessUrl)
    // Transport failures are reported by FileUpload; only a failed settings save offers a save retry.
  }
}
</script>
<style scoped lang="less">
.setting-image {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  max-width: 100%;
  flex-wrap: wrap;
}

.setting-image > img {
  width: 2rem;
  height: 2rem;
  object-fit: contain;
  border-radius: var(--r-2);
}

.setting-image :deep(.ant-upload-wrapper .ant-upload-select) {
  margin: 0;
  padding: 0;
  width: auto;
  height: auto;
  border: 0;
  background: transparent;
}

.setting-image--background {
  flex-direction: column;
  flex-wrap: nowrap;
  align-items: stretch;
  align-self: stretch;
  width: 100%;
  min-height: 5.0625rem;
}

.setting-image--background :deep(.upload-file-container) {
  position: relative;
  flex: 1;
  min-height: 5.0625rem;
}

.setting-image--background :deep(.upload-file-container > .ant-upload-wrapper) {
  position: absolute;
  inset: 0;
}

.setting-image--background :deep(.ant-upload-list) {
  display: none;
}

.setting-image--background :deep(.ant-upload-wrapper .ant-upload-select) {
  width: 100%;
  height: 100%;
}

.setting-image--background :deep(.platform-image-trigger img) {
  object-fit: cover;
}

.setting-image > img.setting-image__background {
  flex: 1;
  width: 100%;
  height: 0;
  min-height: 5.0625rem;
  object-fit: cover;
}
</style>
