<template>
  <MdPreview :id="previewId" :model-value="content" :language="language"
    :sanitize="sanitizeHelpMarkdown" preview-theme="github" class="markdown-preview" />
</template>

<script setup lang="ts">
import { computed, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import { MdPreview } from 'md-editor-v3'
import 'md-editor-v3/lib/style.css'
import { sanitizeHelpMarkdown } from '@jetlinks-web-core/utils/documentHelpMarkdown'

/** 只读 Markdown 正文；不预转 HTML，滚动和外框由宿主承担。 */
defineProps<{ content: string }>()
const { locale } = useI18n()
const previewId = `markdown-preview-${useId()}`
const language = computed(() => locale.value.startsWith('zh') ? 'zh-CN' : 'en-US')
</script>

<style scoped>
.markdown-preview {
  --md-color: var(--jet-theme-text);
  --md-bk-color: transparent;
  min-width: 0;
  max-width: 100%;
  background: transparent;
}
.markdown-preview :deep(.md-editor-preview-wrapper) { padding: 0; min-width: 0; }
.markdown-preview :deep(.md-editor-preview) {
  --md-theme-link-color: var(--jet-theme-primary);
  --md-theme-border-color: var(--jet-theme-border-secondary);
  --md-theme-bg-color: var(--jet-theme-bg-container);
  --md-theme-bg-color-inset: var(--jet-theme-bg-layout);
  color: var(--jet-theme-text);
  font-size: var(--fs-14, 14px);
  line-height: 1.75;
  overflow-wrap: break-word;
  word-break: normal;
}
.markdown-preview :deep(h1), .markdown-preview :deep(h2), .markdown-preview :deep(h3),
.markdown-preview :deep(h4), .markdown-preview :deep(h5), .markdown-preview :deep(h6) {
  margin-block: 1.5em 0.65em;
  color: var(--jet-theme-text);
  font-weight: 600;
  line-height: 1.5;
}
.markdown-preview :deep(h1) { font-size: var(--fs-22, 22px); }
.markdown-preview :deep(h2) { font-size: var(--fs-18, 18px); }
.markdown-preview :deep(h3) { font-size: var(--fs-16, 16px); }
.markdown-preview :deep(h4), .markdown-preview :deep(h5), .markdown-preview :deep(h6) { font-size: var(--fs-14, 14px); }
.markdown-preview :deep(.md-editor-preview > :first-child) { margin-top: 0; }
.markdown-preview :deep(.md-editor-preview > :last-child) { margin-bottom: 0; }
.markdown-preview :deep(p), .markdown-preview :deep(ul), .markdown-preview :deep(ol) { margin-block: 0.75em; }
.markdown-preview :deep(ul), .markdown-preview :deep(ol) { padding-inline-start: 1.5em; }
.markdown-preview :deep(ul) { list-style-type: disc; }
.markdown-preview :deep(ol) { list-style-type: decimal; }
.markdown-preview :deep(li + li) { margin-top: 0.25em; }
.markdown-preview :deep(pre) { max-width: 100%; overflow-x: auto; font-size: var(--fs-12, 12px); }
.markdown-preview :deep(code) { overflow-wrap: anywhere; }
.markdown-preview :deep(pre code) { font-size: var(--fs-12, 12px); line-height: 1.7; overflow-wrap: normal; white-space: pre; }
.markdown-preview :deep(table) { display: block; max-width: 100%; overflow-x: auto; font-size: inherit; }
.markdown-preview :deep(th), .markdown-preview :deep(td) {
  min-width: 6em;
  padding: var(--space-2) var(--space-3);
  border-color: var(--jet-theme-border-secondary);
  overflow-wrap: normal;
  word-break: normal;
}
.markdown-preview :deep(th) { background: var(--jet-theme-bg-layout); font-weight: 600; }
.markdown-preview :deep(img) { max-width: 100%; height: auto; }
.markdown-preview :deep(blockquote) { color: var(--jet-theme-text-secondary); border-color: var(--jet-theme-border-secondary); }
.markdown-preview :deep(a) { color: var(--jet-theme-primary); }
.markdown-preview :deep(a:hover) { color: var(--jet-theme-primary-hover); }
.markdown-preview :deep([data-copy]), .markdown-preview :deep([copy-content]) { cursor: copy; text-decoration: underline dotted; text-underline-offset: 0.2em; }
</style>
