<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { UploadChangeParam, UploadFile } from 'ant-design-vue'
import FileUpload from '../Upload/File/index.vue'
import { getFileUrlById } from '../../services/file-address'
import { fileValue } from '../../object-capability/fileValue'
import { objectOverviewMessages } from './messages'

const props = defineProps<{ modelValue?: unknown }>()
const emit = defineEmits<{ 'update:modelValue': [value: unknown]; validation: [error: string | undefined] }>()
const { t } = useI18n({ useScope: 'local', messages: objectOverviewMessages })
const error = ref<string>()
const files = computed<UploadFile[]>(() => {
  const value = fileValue(props.modelValue)
  return value
    ? [{ uid: value.id, name: value.name, status: 'done', url: getFileUrlById(encodeURIComponent(value.id)) }]
    : []
})
function report(value?: string) {
  error.value = value
  emit('validation', value)
}
function change(info: UploadChangeParam) {
  if (info.file.status === 'uploading') report(t('fileUploading'))
  else if (info.file.status === 'done') {
    const value = info.file.response?.success === false ? undefined : fileValue(info.file.response?.result)
    if (!value) {
      report(t('fileUploadFailed'))
      return
    }
    emit('update:modelValue', value)
    report()
  } else if (info.file.status === 'error') report(t('fileUploadFailed'))
  else if (info.file.status === 'removed') report()
}
function remove() {
  emit('update:modelValue', null)
  report()
}
onBeforeUnmount(() => emit('validation', undefined))
</script>
<template>
  <div class="object-file-input">
    <FileUpload
      :value="files"
      :multiple="false"
      :max-count="1"
      :size="Infinity"
      :btn-text="t('selectFile')"
      @upload-change="change"
      @remove="remove"
    />
    <span
      v-if="error"
      role="status"
    >
      {{ error }}
    </span>
  </div>
</template>
<style scoped>
.object-file-input {
  min-width: 0;
}
.object-file-input > [role='status'] {
  display: block;
  margin-top: var(--space-2);
  color: var(--ant-color-text-secondary);
}
</style>
