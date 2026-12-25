<template>
  <div
    :class="['page-route-skeleton', `page-route-skeleton--${variant}`]"
    :aria-hidden="variant === 'detail' ? undefined : true"
  >
    <LayoutSkeleton v-if="variant === 'layout'" />
    <DetailSkeleton
      v-else-if="variant === 'detail'"
      :body-preset="bodyPreset"
      :tab-count="tabCount"
      :show-tabs="showTabs"
    />
    <ContentSkeleton v-else />
  </div>
</template>

<script setup lang="ts">
import ContentSkeleton from './ContentSkeleton.vue'
import DetailSkeleton, { type DetailSkeletonBodyPreset } from './DetailSkeleton.vue'
import LayoutSkeleton from './LayoutSkeleton.vue'

defineOptions({ name: 'PageRouteSkeleton' })

type SkeletonVariant = 'content' | 'layout' | 'detail'

withDefaults(defineProps<{
  variant?: SkeletonVariant
  bodyPreset?: DetailSkeletonBodyPreset
  tabCount?: number
  showTabs?: boolean
}>(), {
  variant: 'content',
  bodyPreset: 'split',
  tabCount: 5,
  showTabs: true,
})
</script>

<style lang="less" src="./style.less"></style>
