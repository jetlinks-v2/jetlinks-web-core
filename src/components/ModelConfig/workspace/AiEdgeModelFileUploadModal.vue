<template>
  <a-modal
    :open="open"
    :title="locale.aiEdgeUploadTitle"
    :ok-text="locale.confirm"
    :cancel-text="locale.cancel"
    :confirm-loading="confirming"
    :ok-button-props="{ disabled: !canSubmit }"
    :cancel-button-props="{ disabled: confirming }"
    :mask-closable="!confirming"
    :keyboard="!confirming"
    @ok="confirm"
    @cancel="emit('cancel')"
  >
    <a-form layout="vertical" :disabled="confirming">
      <a-form-item :label="uploadLabel" required>
        <a-upload
          :show-upload-list="false"
          :accept="accept"
          :before-upload="beforeUpload"
        >
          <a-button>
            <AIcon type="UploadOutlined" />
            {{ locale.selectFile }}
          </a-button>
        </a-upload>
        <div v-if="file" class="ai-edge-file-upload__selected" :title="file.name">
          <AIcon type="FileZipOutlined" />
          <span>{{ file.name }}</span>
        </div>
        <div class="ai-edge-file-upload__hint">{{ locale.aiEdgeUploadDescription }}</div>
      </a-form-item>
      <AiEdgeModelFileMetadataEditor
        ref="metadataEditorRef"
        :name="file?.name"
        :path="path"
        :metadata="metadata"
        :locale="locale"
        :disabled="confirming"
        @update:metadata="emit('update:metadata', $event)"
      />
    </a-form>
  </a-modal>
</template>

<script setup lang="ts">
import { computed, ref, watch, type PropType } from 'vue'
import type { LocaleText } from './types'
import AiEdgeModelFileMetadataEditor from './AiEdgeModelFileMetadataEditor.vue'

const props = defineProps({
  open: { type: Boolean, default: false },
  path: { type: String, required: true },
  locale: { type: Object as PropType<LocaleText>, required: true },
  metadata: { type: String, default: undefined },
  confirming: { type: Boolean, default: false }
})

const emit = defineEmits<{
  (event: 'cancel'): void
  (event: 'confirm', payload: { path: string; file: File; metadata?: string }): void
  (event: 'update:metadata', value?: string): void
}>()

const file = ref<File>()
const metadataEditorRef = ref<{ validate: () => boolean }>()
const isCodePath = computed(() => props.path === 'python' || props.path.startsWith('python/'))
const accept = computed(() => isCodePath.value
  ? '.py,.pyi,.txt,.md,.json,.yaml,.yml,.toml,.ini,.cfg,.conf,.env,.properties,.xml,.proto,.zip,application/zip,application/x-zip-compressed'
  : '.zip,application/zip,application/x-zip-compressed')
const uploadLabel = computed(() => isCodePath.value ? props.locale.selectFile : props.locale.aiEdgeUploadArchive)
const canSubmit = computed(() => !!file.value)

watch(() => props.open, open => {
  if (!open) {
    file.value = undefined
  }
})

function beforeUpload(value: File) {
  file.value = value
  return false
}

function confirm() {
  if (!file.value) return
  if (!metadataEditorRef.value?.validate()) return
  emit('confirm', { path: props.path, file: file.value, metadata: props.metadata })
}
</script>

<style scoped lang="less">
.ai-edge-file-upload__selected {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-width: 0;
  margin-top: var(--space-2);
  color: var(--ink-1);
}

.ai-edge-file-upload__selected span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ai-edge-file-upload__hint {
  margin-top: var(--space-2);
  color: var(--ink-3);
  font-size: var(--fs-12);
}
</style>
