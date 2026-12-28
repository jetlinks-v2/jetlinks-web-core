<template>
  <div class="image-container">
    <a-spin :spinning="isLoading" style="width: 100%; height: 100%;">
      <img
        v-if="image.src.value || image.failed.value"
        ref="imgRef"
        :src="image.src.value || (image.failed.value ? (fallback || DEFAULT_IMAGE_FALLBACK) : '')"
        :referrerpolicy="image.referrerpolicy.value"
        @error="handleImageError"
        @load="handleImageLoad"
        :width="width"
        :height="height"
        :alt="alt"
      />
    </a-spin>
  </div>
</template>

<script setup lang="ts">
import { useFileReadImage } from '@jetlinks-web-core/hooks/useFileReadImage'
import { DEFAULT_IMAGE_FALLBACK } from './fallback'
import { ref, computed, watch, onBeforeUnmount } from 'vue'
import { imageProps } from 'ant-design-vue/es/vc-image/src/Image'

const props = defineProps({
  ...imageProps(),
  width: {
    type: Number,
  },
  height: {
    type: Number,
  },
  preview: {
    type: Boolean,
    default: false
  },
  alt: { type: String, default: '' },
  imageSource: { type: String as () => 'platform' | 'external', default: 'platform' },
  fallback: { type: String, default: '' },
})

const resolvedSource = computed(() => {
  const value = props.src || ''
  const isVersionLocal22 = value && value.includes('/images') && value.endsWith('.png')
  const isVersionLocal23 = value && value.includes('/assets') && value.startsWith('/src') && value.endsWith('.png')
  if (!import.meta.env.DEV && isVersionLocal22 && isVersionLocal23) return `/assets/${value.split('/').pop()}`
  return value
})
const image = useFileReadImage(() => resolvedSource.value, () => props.imageSource as 'platform' | 'external')
const isLoading = ref(false); //是否显示加载状态
const imgRef = ref();
let loadTimer: number | undefined; //加载图片的定时器

onBeforeUnmount(() => {
  if (loadTimer) {
    clearTimeout(loadTimer);
  }
})

const cleanTimer = () => {
  if (loadTimer) {
    window.clearTimeout(loadTimer);
  }
}

const startTimer = () => {
  // 设置短暂延迟后显示加载状态
  cleanTimer()
  loadTimer = window.setTimeout(() => {
    if(!isLoading.value) {
      isLoading.value = true;
    }
  }, 300);
}

watch([() => resolvedSource.value, () => props.imageSource], () => {
  cleanTimer()
  isLoading.value = false
  if (image.src.value) startTimer()
}, { immediate: true })
function handleImageError() {
  if (image.failed.value) { cleanTimer(); isLoading.value = false; return }
  if (image.handleError()) { cleanTimer(); isLoading.value = false }
}
function handleImageLoad() { cleanTimer(); isLoading.value = false }
</script>

<style scoped>
.image-container { position: relative; display: inline-block; }
.image-container img { width: 100%; height: 100%; }
</style>
