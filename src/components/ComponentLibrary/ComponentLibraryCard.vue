<template>
  <div class="component-library-card" :class="{ 'is-clickable': clickable }">
    <component
      :is="clickable ? 'button' : 'a'"
      class="component-library-choice"
      :type="clickable ? 'button' : undefined"
      :disabled="clickable && disabled"
      :aria-label="clickable ? name : undefined"
      :title="name"
      :draggable="!disabled"
      @click="clickable && !disabled && emit('pick', $event)"
      @mouseenter="emit('prefetch')"
      @dragstart="emit('dragstart', $event)"
      @dragend="emit('dragend')"
    >
      <span class="component-library-preview">
        <slot name="preview">
          <img v-if="url" :key="url" :src="getFileReadUrl(url)" alt="" draggable="false" loading="lazy" @error="onImageError" />
          <AppstoreOutlined v-else class="component-library-icon" aria-hidden="true" />
        </slot>
        <slot name="overlay" />
      </span>
      <span v-if="clickable" class="component-library-name">{{ name }}</span>
    </component>
    <span v-if="!clickable" class="component-library-name" :title="name">{{ name }}</span>
    <slot name="actions" />
  </div>
</template>

<script setup lang="ts">
import { getFileReadUrl } from '@jetlinks-web-core/services/file-address'
import { AppstoreOutlined } from '@ant-design/icons-vue'
import type { ComponentThumbnail } from './thumbnail'
import { useComponentThumbnail } from './useComponentThumbnail'

const props = defineProps<{
  name?: string
  thumbnail?: ComponentThumbnail
  clickable?: boolean
  disabled?: boolean
}>()
const emit = defineEmits<{
  pick: [event: MouseEvent]
  prefetch: []
  dragstart: [event: DragEvent]
  dragend: []
}>()
const { url, onImageError } = useComponentThumbnail(() => props.thumbnail)
</script>

<style scoped>
.component-library-card {
  position: relative;
  min-width: 0;
  text-align: center;
  color: var(--component-library-text, var(--ink-2, #475569));
}
.component-library-choice {
  display: block;
  width: 100%;
  min-width: 0;
  padding: 0;
  border: 0;
  color: inherit;
  background: none;
  font: inherit;
  cursor: grab;
}
.is-clickable .component-library-choice {
  cursor: pointer;
}
.component-library-choice:disabled {
  cursor: not-allowed;
}
.component-library-choice:focus-visible {
  outline: 2px solid var(--ant-primary-color, #1677ff);
  outline-offset: 2px;
  border-radius: var(--component-library-radius, 9px);
}
.component-library-preview {
  position: relative;
  box-sizing: border-box;
  display: grid;
  place-items: center;
  width: 100%;
  min-width: 0;
  min-height: var(--component-library-preview-height, 64px);
  padding: var(--component-library-preview-padding, 8px);
  border: 1px solid var(--component-library-border, color-mix(in srgb, var(--ink-1, #0f172a) 6%, transparent));
  border-radius: var(--component-library-radius, 9px);
  background: var(--component-library-background, var(--bg-sunken, #f4f6fa));
}
.component-library-choice:is(:hover, :focus-visible):not(:disabled) .component-library-preview {
  border-color: var(--ant-primary-color, #1677ff);
  background: var(--component-library-hover, var(--bg, #ffffff));
}
.component-library-preview img {
  width: 48px;
  max-width: 100%;
  height: 48px;
  object-fit: contain;
}
.component-library-icon {
  font-size: 22px;
}
.component-library-name {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: var(--component-library-name-lines, 2);
  margin-top: var(--component-library-name-gap, 4px);
  color: var(--component-library-label, inherit);
  overflow: hidden;
  overflow-wrap: anywhere;
  font-size: var(--component-library-font-size, 12px);
  line-height: var(--component-library-line-height, 18px);
}
</style>
