<template>
  <section class="ai-edge-model-files" :aria-label="workspace.text.modelFiles">
    <header class="ai-edge-model-files__header">
      <strong>{{ workspace.text.modelFiles }}</strong>
      <span>{{ workspace.files.length }}</span>
    </header>
    <div class="ai-edge-model-files__grid">
      <article
        v-for="card in cards"
        :key="card.key"
        class="ai-edge-model-files__card"
        :class="{
          'ai-edge-model-files__card--empty': !card.file,
          'ai-edge-model-files__card--clickable': !card.file && !workspace.props.readOnly,
          'ai-edge-model-files__card--changed': card.file?.modified,
        }"
        @click="!card.file && workspace.openAiEdgeAddFile(card.path)"
      >
        <template v-if="card.file">
          <div class="ai-edge-model-files__card-head">
            <span class="ai-edge-model-files__path">{{ pathLabel(card.path) }}</span>
            <a-tag v-if="card.file.modified" class="ai-edge-model-files__changed-tag">{{ workspace.text.modified }}</a-tag>
            <a-tag v-if="card.file.extract" color="orange">{{ workspace.text.extractFile }}</a-tag>
          </div>
          <div class="ai-edge-model-files__file-name" :title="card.file.name">
            <AIcon :type="isZipFile(card.file.name) ? 'FileZipOutlined' : 'FileOutlined'" />
            <span>{{ card.file.name }}</span>
          </div>
          <div class="ai-edge-model-files__meta">
            <a-tag v-for="format in card.file.format" :key="format" color="blue">
              {{ workspace.formatNameMap.get(format) || format }}
            </a-tag>
            <span v-if="!card.file.format?.length">{{ workspace.text.sharedFile }}</span>
            <span v-if="card.file.size">{{ formatBytes(card.file.size) }}</span>
          </div>
          <div class="ai-edge-model-files__actions" @click.stop>
            <a-popover trigger="hover" placement="topLeft">
              <template #content>
                <dl class="ai-edge-model-files__details">
                  <template v-for="item in detailItems(card.file)" :key="item.label">
                    <dt>{{ item.label }}</dt>
                    <dd :class="{ 'ai-edge-model-files__details-value--mono': item.mono }">{{ item.value }}</dd>
                  </template>
                </dl>
              </template>
              <a-button type="text" size="small" :aria-label="workspace.text.viewProperty">
                <AIcon type="InfoCircleOutlined" />
              </a-button>
            </a-popover>
            <a-tooltip :title="workspace.text.metadata">
              <a-button
                v-if="!workspace.props.readOnly"
                type="text"
                size="small"
                :aria-label="workspace.text.metadata"
                @click="workspace.openAiEdgeMetadata(card.file!)"
              >
                <AIcon type="SettingOutlined" />
              </a-button>
            </a-tooltip>
            <a-tooltip :title="workspace.text.downloadFile">
              <a-button
                v-if="card.file.url"
                type="text"
                size="small"
                :aria-label="workspace.text.downloadFile"
                  @click="workspace.downloadAiEdgeFile(card.file!)"
              >
                <AIcon type="DownloadOutlined" />
              </a-button>
            </a-tooltip>
            <template v-if="!workspace.props.readOnly">
              <a-upload
                :show-upload-list="false"
                :accept="acceptForPath(card.path)"
                :before-upload="value => workspace.replaceAiEdgeFile(card.file!, value)"
              >
                <a-tooltip :title="workspace.text.aiEdgeUploadReplace">
                  <a-button type="text" size="small" :disabled="workspace.fileSaving" :aria-label="workspace.text.aiEdgeUploadReplace">
                    <AIcon type="UploadOutlined" />
                  </a-button>
                </a-tooltip>
              </a-upload>
              <a-tooltip :title="workspace.text.delete">
                <a-button
                  type="text"
                  danger
                  size="small"
                  :aria-label="workspace.text.delete"
                  :disabled="workspace.fileSaving"
                  @click="workspace.deleteAiEdgeFile(card.file!)"
                >
                  <AIcon type="DeleteOutlined" />
                </a-button>
              </a-tooltip>
            </template>
          </div>
        </template>
        <template v-else>
          <AIcon class="ai-edge-model-files__empty-icon" type="PlusOutlined" />
          <strong>{{ pathLabel(card.path) }}</strong>
          <span>{{ workspace.props.readOnly ? workspace.text.aiEdgeReadOnlyEmpty : workspace.text.aiEdgeUploadEmpty }}</span>
        </template>
      </article>
    </div>
    <AiEdgeModelFileUploadModal
      :open="workspace.aiEdgeAddFileVisible"
      :path="workspace.aiEdgeAddFilePath"
      :locale="workspace.text"
      :confirming="workspace.fileSaving"
      v-model:metadata="workspace.aiEdgeAddFileMetadata"
      @cancel="workspace.closeAiEdgeAddFile"
      @confirm="workspace.addAiEdgeFile"
    />
    <a-modal
      :open="workspace.aiEdgeMetadataVisible"
      :title="workspace.text.metadata"
      :ok-text="workspace.text.confirm"
      :cancel-text="workspace.text.cancel"
      :confirm-loading="workspace.fileSaving"
      :mask-closable="!workspace.fileSaving"
      :keyboard="!workspace.fileSaving"
      @ok="confirmMetadata"
      @cancel="workspace.closeAiEdgeMetadata"
    >
      <AiEdgeModelFileMetadataEditor
        v-if="workspace.aiEdgeMetadataFile"
        ref="metadataEditorRef"
        v-model:metadata="workspace.aiEdgeMetadataDraft"
        :name="workspace.aiEdgeMetadataFile.name"
        :path="workspace.aiEdgeMetadataFile.path"
        :locale="workspace.text"
        :disabled="workspace.fileSaving"
        @valid="workspace.aiEdgeMetadataValid = $event"
      />
    </a-modal>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, type PropType } from 'vue'
import type { ModelConfigWorkspace } from './useModelConfigWorkspace'
import type { ModelFile } from '../modelFileDirectory'
import AiEdgeModelFileUploadModal from './AiEdgeModelFileUploadModal.vue'
import AiEdgeModelFileMetadataEditor from './AiEdgeModelFileMetadataEditor.vue'

const props = defineProps({
  workspace: { type: Object as PropType<ModelConfigWorkspace>, required: true }
})

const metadataEditorRef = ref<{ validate: () => boolean }>()

function confirmMetadata() {
  if (!metadataEditorRef.value?.validate()) return
  props.workspace.saveAiEdgeMetadata()
}

const fixedPaths = ['models', 'python'] as const

const cards = computed(() => {
  const usedFixedPaths = new Set<string>()
  const result: Array<{ key: string; path: string; file?: ModelFile }> = []
  for (const path of fixedPaths) {
    const files = props.workspace.files.filter(file => file.path === path)
    if (files.length) {
      usedFixedPaths.add(path)
      files.forEach(file => result.push({ key: file.id || `${path}/${file.name}`, path, file }))
    } else {
      result.push({ key: `empty:${path}`, path })
    }
  }
  props.workspace.files
    .filter(file => !usedFixedPaths.has(file.path || '') && !fixedPaths.includes(file.path as typeof fixedPaths[number]))
    .forEach(file => result.push({ key: file.id || `${file.path || ''}/${file.name}`, path: file.path || '', file }))
  return result
})

function pathLabel(path: string) {
  const labels: Record<string, string> = {
    models: props.workspace.text.modelFiles,
    python: props.workspace.text.codeFiles,
    skill: props.workspace.text.skillFiles,
  }
  const normalizedPath = path || ''
  const root = normalizedPath.split('/')[0]
  const label = labels[root] || normalizedPath || props.workspace.text.rootDirectory
  return normalizedPath && labels[root] ? `${label}(${normalizedPath})` : label
}

function formatBytes(value: number) {
  if (value < 1024) return `${value} B`
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`
  if (value < 1024 * 1024 * 1024) return `${(value / (1024 * 1024)).toFixed(1)} MB`
  return `${(value / (1024 * 1024 * 1024)).toFixed(1)} GB`
}

function isZipFile(name: string) {
  return name.toLowerCase().endsWith('.zip')
}

function acceptForPath(path: string) {
  return path === 'python' || path.startsWith('python/')
    ? '.py,.pyi,.txt,.md,.json,.yaml,.yml,.toml,.ini,.cfg,.conf,.env,.properties,.xml,.proto,.zip,application/zip,application/x-zip-compressed'
    : '.zip,application/zip,application/x-zip-compressed'
}

function detailItems(file: ModelFile) {
  const items: Array<{ label: string; value: string; mono?: boolean }> = [
    { label: props.workspace.text.fileName, value: file.name },
    { label: props.workspace.text.filePath, value: file.path || props.workspace.text.rootDirectory, mono: true },
  ]
  if (file.size != null) items.push({ label: props.workspace.text.fileSize, value: formatBytes(file.size) })
  if (file.fileKey) items.push({ label: props.workspace.text.fileKey, value: file.fileKey, mono: true })
  if (file.md5) items.push({ label: props.workspace.text.fileMd5, value: file.md5, mono: true })
  if (file.sha256) items.push({ label: props.workspace.text.fileSha256, value: file.sha256, mono: true })
  if (file.format?.length) items.push({ label: props.workspace.text.fileFormat, value: file.format.map(id => props.workspace.formatNameMap.get(id) || id).join(', ') })
  if (file.metadata) items.push({ label: props.workspace.text.metadata, value: file.metadata, mono: true })
  return items
}
</script>

<style scoped lang="less">
.ai-edge-model-files {
  display: flex;
  flex: 1;
  min-height: 0;
  flex-direction: column;
  gap: var(--space-4);
  padding: var(--space-4);
  overflow: auto;
  background: var(--bg);
}

.ai-edge-model-files__header {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  color: var(--ink-1);
}

.ai-edge-model-files__header span {
  min-width: 1.5rem;
  padding: 0 var(--space-2);
  border-radius: var(--r-pill);
  color: var(--ink-2);
  background: var(--bg);
  font-size: var(--fs-12);
  line-height: 1.25rem;
  text-align: center;
}

.ai-edge-model-files__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 18rem), 1fr));
  gap: var(--space-4);
  align-content: start;
}

.ai-edge-model-files__card {
  display: flex;
  min-height: 12rem;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-4);
  border: 1px solid var(--line);
  border-radius: var(--r-3);
  background: var(--bg);
  color: var(--ink-1);
  cursor: default;
  transition: border-color 0.2s, box-shadow 0.2s;
}

.ai-edge-model-files__card:hover {
  border-color: color-mix(in srgb, var(--primary-color) 45%, var(--line));
}

.ai-edge-model-files__card--changed {
  border-color: var(--primary-color);
  background: color-mix(in srgb, var(--primary-color) 4%, var(--bg));
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--primary-color) 12%, transparent);
}

.ai-edge-model-files__card-head :deep(.ai-edge-model-files__changed-tag) {
  border-color: #87e8de;
  background: #e6fffb;
  color: #08979c;
  font-weight: 500;
}

.ai-edge-model-files__card--clickable {
  cursor: pointer;
}

.ai-edge-model-files__card--empty {
  align-items: center;
  justify-content: center;
  border-style: dashed;
  color: var(--ink-2);
  text-align: center;
}

.ai-edge-model-files__card-head,
.ai-edge-model-files__meta,
.ai-edge-model-files__actions {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

.ai-edge-model-files__details {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: var(--space-1) var(--space-3);
  min-width: 16rem;
  max-width: 28rem;
  margin: 0;
  font-size: var(--fs-12);
}

.ai-edge-model-files__details dt {
  color: var(--ink-3);
  white-space: nowrap;
}

.ai-edge-model-files__details dd {
  min-width: 0;
  margin: 0;
  overflow-wrap: anywhere;
  color: var(--ink-1);
}

.ai-edge-model-files__details-value--mono {
  font-family: var(--font-family-mono, monospace);
}

.ai-edge-model-files__card-head {
  justify-content: space-between;
}

.ai-edge-model-files__path {
  color: var(--ink-2);
  font-size: var(--fs-12);
}

.ai-edge-model-files__file-name {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-width: 0;
  padding-block: var(--space-2);
  font-weight: 600;
}

.ai-edge-model-files__file-name span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ai-edge-model-files__meta {
  min-height: 1.5rem;
  flex-wrap: wrap;
  color: var(--ink-3);
  font-size: var(--fs-12);
}

.ai-edge-model-files__actions {
  margin-top: auto;
  justify-content: flex-end;
}

.ai-edge-model-files__empty-icon {
  font-size: 1.5rem;
  color: var(--primary-color);
}
</style>
