<template>
  <div class="j-md-editor">
    <div v-if="hasAddonToolbar" class="j-md-editor__addon-toolbar">
      <div v-if="sectionTemplates.length" class="j-md-editor__section-bar">
        <span class="j-md-editor__bar-label">插入</span>
        <button
          v-for="tpl in sectionTemplates"
          :key="tpl.key"
          class="j-md-editor__section-btn"
          type="button"
          :disabled="isDisabled"
          @click="insertSection(tpl)"
        >
          + {{ tpl.label }}
        </button>
      </div>
      <span v-if="domainHint" class="j-md-editor__domain-hint">{{ domainHint }}</span>
      <slot name="toolbar-actions" />
    </div>

    <div
      class="j-md-editor__surface"
      :class="{
        'is-disabled': isDisabled,
        'is-dragover': dragActive,
      }"
      @dragenter.prevent="handleDragEnter"
      @dragover.prevent="handleDragOver"
      @dragleave.prevent="handleDragLeave"
      @drop.prevent="handleDrop"
    >
      <input ref="fileInputRef" type="file" multiple class="j-md-editor__file-input" tabindex="-1" aria-hidden="true" style="display: none" @change="handleFileInputChange" />

      <div v-if="isDisabled && slots['toolbar-right']" class="j-md-editor__readonly-toolbar">
        <slot name="toolbar-right" />
      </div>

      <CloudEmpty v-if="isDisabled && !text.trim()" :description="mergedTexts.emptyDescription" class="j-md-editor__empty" />

      <MdPreview
        v-else-if="isDisabled"
        :id="previewId"
        class="j-md-editor__preview-only"
        :model-value="text"
        :language="editorLanguage"
        :theme="theme"
        :preview-theme="previewTheme"
        :code-theme="codeTheme"
        :sanitize="previewHtml"
      />

      <MdEditor
        v-else
        ref="editorRef"
        v-model="text"
        :class="slots['toolbar-right'] ? 'j-md-editor__inner has-toolbar-right' : 'j-md-editor__inner'"
        :style="{ height: editorHeight }"
        :placeholder="placeholder"
        :language="editorLanguage"
        :theme="theme"
        :toolbars="mergedToolbars"
        :footers="[]"
        :input-box-width="inputBoxWidth"
        :show-toolbar-name="false"
        :preview-theme="previewTheme"
        :code-theme="codeTheme"
        :sanitize="previewHtml"
        :on-upload-img="handleUploadImages"
      >
        <template #defToolbars>
          <NormalToolbar
            v-if="showUploadFileToolbar"
            :title="mergedTexts.uploadFile"
            @onClick="openFilePicker"
          >
            <span class="j-md-editor__toolbar-icon" aria-hidden="true">
              <AIcon type="PaperClipOutlined" />
            </span>
          </NormalToolbar>
          <div v-if="slots['toolbar-right']" class="j-md-editor__toolbar-right">
            <slot name="toolbar-right" />
          </div>
        </template>
      </MdEditor>

      <div v-if="dragActive && !isDisabled" class="j-md-editor__drop-mask">
        <div class="j-md-editor__drop-title">{{ mergedTexts.dropTitle }}</div>
        <div class="j-md-editor__drop-subtitle">{{ mergedTexts.dropSubtitle }}</div>
      </div>
    </div>

    <div v-if="!isDisabled" class="j-md-editor__hint-row">
      <span class="j-md-editor__hint">
        {{ uploading ? mergedTexts.uploading : mergedTexts.uploadHint }}
      </span>
    </div>

    <p v-if="uploadError" class="j-md-editor__error">{{ uploadError }}</p>
  </div>
</template>

<script setup lang="ts">
import { previewMarkdownFiles } from '@jetlinks-web-core/utils/documentHelpMarkdown'
import { MdEditor, MdPreview, NormalToolbar } from 'md-editor-v3'
import 'md-editor-v3/lib/style.css'
import { useMarkdownEditor, type MarkdownEditorProps, type MarkdownEditorEvents } from './useMarkdownEditor'

export type { MarkdownEditorTexts } from './useMarkdownEditor'
export type { SectionTemplate } from './useMarkdownEditor'
const previewHtml = (html: string) => previewMarkdownFiles(props.sanitize?.(html) ?? html)
const props = withDefaults(
  defineProps<MarkdownEditorProps>(),
  {
    modelValue: '',
    rows: 12,
    placeholder: '',
    emptyDescription: undefined,
    disabled: false,
    language: undefined,
    theme: 'light',
    previewTheme: 'github',
    codeTheme: 'atom',
    inputBoxWidth: undefined,
    toolbars: undefined,
    texts: undefined,
    showUploadFileToolbar: true,
    readonly: false,
    sectionTemplates: () => [],
    domainHint: '',
  },
)
const emit = defineEmits<MarkdownEditorEvents>()
const {
  slots, text, editorRef, fileInputRef, uploadError, uploading, dragActive, previewId, editorLanguage,
  isDisabled, sectionTemplates, domainHint, hasAddonToolbar, editorHeight, mergedToolbars, mergedTexts,
  inputBoxWidth, openFilePicker, insertSection, handleUploadImages, handleFileInputChange,
  handleDragEnter, handleDragOver, handleDragLeave, handleDrop
} = useMarkdownEditor(props, emit)
</script>

<style scoped src="./markdown-editor.css"></style>
