<template>
  <span ref="viewport" class="auto-fit-text" :class="{ 'auto-fit-text--inherit': maxSize === 'inherit' }">
    <span v-if="maxSize === 'inherit'" ref="naturalContent" class="auto-fit-text__measure" aria-hidden="true">{{ text }}</span>
    <a-tooltip :title="tooltip && overflowing ? text : undefined">
      <span ref="content" :class="{ 'auto-fit-text__fitted': maxSize === 'inherit' }" :style="{ fontSize: `${fontSize}px` }">{{ text }}</span>
    </a-tooltip>
  </span>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useContentFit } from '../../hooks/useContentFit'

const props = withDefaults(defineProps<{ text: string; minSize?: number; maxSize?: number | 'inherit'; tooltip?: boolean }>(), {
  minSize: 12,
  maxSize: 14,
  tooltip: true,
})
const viewport = ref<HTMLElement>(), content = ref<HTMLElement>(), naturalContent = ref<HTMLElement>()
const measuredContent = computed(() => props.maxSize === 'inherit' ? naturalContent.value : content.value)
function maximumSize() {
  if (props.maxSize !== 'inherit') return props.maxSize
  return viewport.value && typeof getComputedStyle !== 'undefined' ? parseFloat(getComputedStyle(viewport.value).fontSize) || props.minSize : props.minSize
}
const { fontSize, overflowing, preferredWidth, refresh } = useContentFit({
  viewport, content: measuredContent, minSize: () => props.maxSize === 'inherit' ? Math.min(props.minSize, maximumSize()) : props.minSize, maxSize: maximumSize,
})
watch(() => props.text, refresh, { flush: 'post' })
defineExpose({ preferredWidth, element: viewport })
</script>

<style scoped>
.auto-fit-text {
  display: block;
  flex: 1 1 auto;
  width: 100%;
  min-width: 0;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.auto-fit-text--inherit { position:relative; }
.auto-fit-text__measure { display:inline-block; margin-inline-end:calc(var(--space-1,4px) / 2); visibility:hidden; vertical-align:top; }
.auto-fit-text__fitted { position:absolute; inset:0; overflow:hidden; text-overflow:ellipsis; white-space:inherit; }
</style>
