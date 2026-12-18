<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { getFileUrlById } from '../../services/file-address'
import { fileValue } from '../../object-capability/fileValue'
import { useFileDownload } from '../Upload/File/useFileDownload'
import { objectOverviewMessages } from './messages'
const props = defineProps<{ value?: unknown }>()
const { t } = useI18n({ useScope: 'local', messages: objectOverviewMessages })
const file = computed(() => {
  const info = fileValue(props.value)
  return info
    ? { uid: info.id, name: info.name, status: 'done' as const, url: getFileUrlById(encodeURIComponent(info.id)) }
    : undefined
})
const { handleDownload, isDownloading } = useFileDownload()
</script>
<template>
  <span
    v-if="file"
    class="object-file-value"
  >
    <AIcon type="FileOutlined" />
    <a
      :href="file.url"
      target="_blank"
      rel="noopener noreferrer"
    >
      {{ file.name }}
    </a>
    <a-button
      type="text"
      size="small"
      :loading="isDownloading(file)"
      :aria-label="t('downloadFile', { name: file.name })"
      @click="handleDownload(file)"
    >
      <AIcon type="DownloadOutlined" />
    </a-button>
  </span>
  <span v-else>{{ t('noFile') }}</span>
</template>
<style scoped>
.object-file-value {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  min-width: 0;
  max-width: 100%;
}
.object-file-value > a {
  overflow-wrap: anywhere;
}
.object-file-value > .anticon,
.object-file-value > button {
  flex-shrink: 0;
}
</style>
