<template>
  <div ref="viewport" class="stream-list" :aria-busy="loading">
    <VirtualScroll ref="scroll" v-bind="$attrs" class="stream-list__viewport" :data="data" :item-height="itemHeight" @range-change="emit('rangeChange', $event)" @reach-bottom="loadMore">
      <template #renderItem="row"><slot name="renderItem" v-bind="row" /></template>
      <template #footer>
        <div class="stream-list__feedback" :class="{ 'stream-list__feedback--initial': !data.length }">
          <slot v-if="!data.length && loading" name="initial"><Skeleton active :title="false" :paragraph="{ rows: 3 }" /></slot>
          <slot v-else-if="error" name="error" :error="error" :retry="retry">
            <Alert type="error" :message="t('StreamList.failed')"><template #action><Button size="small" @click="retry">{{ t('StreamList.retry') }}</Button></template></Alert>
          </slot>
          <slot v-else-if="!data.length" name="empty"><Empty :description="t('StreamList.empty')" :image="Empty.PRESENTED_IMAGE_SIMPLE" /></slot>
          <span v-else-if="loading" role="status"><Spin size="small" /> {{ t('StreamList.loadingMore') }}</span>
          <Button v-else-if="hasMore" type="link" @click="loadMore">{{ t('StreamList.loadMore') }}</Button>
          <span v-else>{{ t('StreamList.end') }}</span>
        </div>
      </template>
    </VirtualScroll>
  </div>
</template>
<script setup lang="ts" generic="T extends object">
import { ref, watch } from 'vue'
import { useElementSize } from '@vueuse/core'
import { Alert, Button, Empty, Skeleton, Spin } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import VirtualScroll from '../VirtualScroll/index.vue'

defineOptions({ name: 'StreamList', inheritAttrs: false })
const props = withDefaults(defineProps<{ data: T[]; itemHeight?: number; loading?: boolean; error?: unknown; hasMore?: boolean }>(), {
  itemHeight: 50, loading: false, hasMore: false,
})
defineSlots<{
  renderItem(props: T): unknown
  initial?(): unknown
  empty?(): unknown
  error?(props: { error: unknown; retry: () => void }): unknown
}>()
const emit = defineEmits<{ rangeChange: [range: { start: number; end: number }]; loadMore: []; retry: [] }>()
const { t } = useI18n()
const viewport = ref<HTMLElement>(), scroll = ref<{ scrollTo(top: number): void; getScrollTop(): number }>()
const { height } = useElementSize(viewport)
function loadMore() { if (!props.loading && !props.error && props.hasMore) emit('loadMore') }
function retry() { emit('retry') }
let filledAt = ''
watch([() => props.data.length, height, () => props.itemHeight, () => props.loading, () => props.error, () => props.hasMore], () => {
  if (!props.data.length) { filledAt = ''; return }
  const progress = `${props.data.length}:${height.value}:${props.itemHeight}`
  if (height.value > 0 && props.data.length * props.itemHeight <= height.value && progress !== filledAt && !props.loading && !props.error && props.hasMore) {
    filledAt = progress
    loadMore()
  }
}, { flush: 'post' })
defineExpose({ scrollTo: (top: number) => scroll.value?.scrollTo(top), getScrollTop: () => scroll.value?.getScrollTop() ?? 0 })
</script>
<style scoped>
.stream-list { flex:1; min-height:0; min-width:0; display:flex; flex-direction:column; overflow:hidden; }
.stream-list__viewport { flex:1; min-height:0; height:0; scrollbar-gutter:stable; }
.stream-list__feedback { padding:var(--space-2) 0; color:var(--ink-3); font-size:var(--fs-12,12px); text-align:center; }
.stream-list__feedback--initial { padding:0; text-align:initial; }
</style>
