<template>
  <div class="upload-text-area-wrapper" :style="{ height: areaWrapperHeight + 'px' }">
    <div
      class="input-area-content"
      :class="{ 'only-image-mode': isOnlyImageUpload }"
      dragover.prevent="handleDragOver"
      @dragover.prevent="handleDragOver"
      @dragleave.prevent="handleDragLeave"
      @drop.prevent="handleDrop"
      @mousedown.stop>
      <div class="file-list" v-if="!isOnlyImageUpload && !isLoading && uploadedFiles.length > 0">
        <div class="file-list-header">
          <span>已选择文件 ({{ uploadedFiles.length }})</span>
          <button class="clear-all-btn" @click="clearAllFiles">清空全部</button>
        </div>

        <div class="progress-items">
          <div class="progress-item" v-for="(file, index) in uploadedFiles" :key="file.uid">
            <div class="file-icon">
              <img class="icon" :src="handleSetFileIcon(file.category)" alt="" />
            </div>
            <div class="file-info">
              <span class="name">{{ file.name }}</span>
              <div class="progress">
                <a-progress :percent="file.percent || 0" :status="file.status" :showInfo="false" />
              </div>
            </div>
            <div class="file-size">
              {{ file.size !== undefined && file.size !== null ? formatFileSize(file.size) : $t('comm.table.empty-2') }}
            </div>
            <div class="file-action">
              <a-button type="text" size="small" @click="removeFile(index)" danger>
                <AIcon type="DeleteOutlined" />
              </a-button>
            </div>
          </div>
        </div>
      </div>

      <div class="only-image-wrapper" v-if="isOnlyImageUpload && !isLoading && uploadedFiles.length > 0">
        <div class="image-items">
          <div class="image-item" v-for="(file, index) in uploadedFiles" :key="file.uid">
            <img class="image" :src="getFileReadUrl(file.url)" :alt="file.name" />
            <a-button class="delete-btn" type="text" size="small" @click="removeFile(index)" danger>
              <AIcon type="DeleteOutlined" />
            </a-button>
          </div>
        </div>
      </div>

      <div class="textarea">
        <textarea ref="textareaRef" wrap="hard" :value="inputMessage" :disabled="isInputDisabled" @input="handleInput" @keydown="handleTextAreaKeydown" :placeholder="textareaEditorPlaceholder" />
        <div class="drag-overlay" v-if="isDragOver">
          <div class="icon">📁</div>
          <div class="text">释放文件到此处</div>
        </div>
      </div>
    </div>

    <div class="button-area">
      <slot name="leftOperate"></slot>

      <a-space :size="16">
        <slot name="rightOperate"></slot>
        <a-button v-if="isLoading" shape="circle" type="primary" loading />
        <a-button v-else shape="circle" type="primary" :disabled="disabled" :icon="h(ArrowUpOutlined)" @click="handleSendMessage" />
      </a-space>
    </div>
  </div>
</template>

<script setup lang="ts">
import { getFileReadUrl } from '@jetlinks-web-core/services/file-address'
import { h } from 'vue'
import { ArrowUpOutlined } from '@ant-design/icons-vue'
import { formatFileSize, handleSetFileIcon } from './utils'
import { useChatAttachments, type Props, type Emits } from './useChatAttachments'

const props = withDefaults(defineProps<Props>(), {
  isLoading: false,
  inputHeight: 148,
  originFiles: () => [],
  uploadedFiles: () => [],
  uploadCategories: () => ['video', 'document', 'image', 'audio'],
  isClearAll: false,
  defaultInput: '',
  isInputDisabled: false,
  disabledWithValueTextareaPlaceholder: '',
  textareaPlaceholder: '请描述你的问题或拖拽文件到此处...(Enter发送，Ctrl+Enter换行)',
});
const emit = defineEmits<Emits>();
const {
  inputMessage, isLoading, isDragOver, uploadedFiles, isOnlyImageUpload, areaWrapperHeight,
  textareaEditorPlaceholder, clearAllFiles, removeFile, handleDragOver, handleDragLeave, handleDrop,
  handleInput, handleTextAreaKeydown, disabled, handleSendMessage
} = useChatAttachments(props, emit)
</script>

<style scoped src="./chat-attachments.css"></style>
