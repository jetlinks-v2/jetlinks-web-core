<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { ObjectReference } from '../../object-capability/types'
import ObjectPreview from './ObjectPreview.vue'
import { resolveObjectPreviewPlacement, type ObjectPreviewVerticalSide } from './position'

export interface ObjectPreviewAnchor { x: number; y: number }
export interface ObjectPreviewPopoverProps {
  object: ObjectReference
  /** Coordinates are relative to the supplied container. Without a container they are viewport coordinates. */
  anchor: ObjectPreviewAnchor | null
  container?: HTMLElement | null
  getContainer?: () => HTMLElement | null
  projectId?: string
  businessTypeId?: string
}

const props = withDefaults(defineProps<ObjectPreviewPopoverProps>(), {
  container: null,
  getContainer: undefined,
  projectId: undefined,
  businessTypeId: undefined,
})
const emit = defineEmits<{ close: []; open: [object: ObjectReference] }>()
const { t } = useI18n({ useScope: 'local', messages: {
  zh: { close: '关闭' },
  en: { close: 'Close' },
  ja: { close: '閉じる' },
} })
const root = ref<HTMLElement>()
const position = ref({ left: 0, top: 0 })
const positioned = ref(false)
const visible = computed(() => !!props.anchor)
const target = computed(() => props.getContainer?.() || props.container || null)
const objectKey = computed(() => `${props.object.type}:${props.object.id}:${props.businessTypeId || ''}`)
let lockedVertical: ObjectPreviewVerticalSide | undefined
let lastAnchor: ObjectPreviewAnchor | null = null

function closeOnEscape(event: KeyboardEvent) {
  if (event.key === 'Escape' && visible.value) {
    event.stopPropagation()
    emit('close')
  }
}
let outsidePress: { x: number; y: number; inHost: boolean } | null = null
function onOutsidePointerDown(event: PointerEvent) {
  const element = root.value
  if (!visible.value || !element || element.contains(event.target as Node)) {
    outsidePress = null
    return
  }
  outsidePress = {
    x: event.clientX,
    y: event.clientY,
    inHost: Boolean(target.value?.contains(event.target as Node)),
  }
}
function closeOnOutside(event: MouseEvent) {
  const press = outsidePress
  outsidePress = null
  const element = root.value
  if (!visible.value || !element || element.contains(event.target as Node)) return
  if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 4) return
  if (press?.inHost) return
  emit('close')
}

function updatePosition(anchorChanged = false) {
  if (!props.anchor) return
  const element = root.value
  const host = target.value
  if (!element || typeof window === 'undefined') return
  const hostRect = host?.getBoundingClientRect()
  const maxWidth = Math.max(240, Math.min(360, (hostRect?.width || window.innerWidth) - 24))
  const maxHeight = Math.max(160, Math.min(420, (hostRect?.height || window.innerHeight) - 24))
  if (element.style.maxWidth !== `${maxWidth}px`) element.style.maxWidth = `${maxWidth}px`
  if (element.style.maxHeight !== `${maxHeight}px`) element.style.maxHeight = `${maxHeight}px`
  const width = element.offsetWidth || Math.min(maxWidth, 320)
  const height = element.offsetHeight || Math.min(maxHeight, 260)
  const bounds = { width: hostRect?.width || window.innerWidth, height: hostRect?.height || window.innerHeight }
  const reserveHeight = Math.min(maxHeight, 320)
  // 仅在画布平移/缩放导致锚点明显移出当前侧空间时才重新评估上下方向；异步内容撑高期间始终锁定方向，避免从下方跳到上方。
  if (anchorChanged && lockedVertical) {
    const spaceBelow = bounds.height - 12 - (props.anchor.y + 12)
    const spaceAbove = props.anchor.y - 12 - 12
    const currentSpace = lockedVertical === 'below' ? spaceBelow : spaceAbove
    const oppositeSpace = lockedVertical === 'below' ? spaceAbove : spaceBelow
    if (currentSpace < height && oppositeSpace >= height) lockedVertical = undefined
  }
  const next = resolveObjectPreviewPlacement(props.anchor, { width, height }, bounds, 12, 12, {
    preferredVertical: lockedVertical,
    reserveHeight,
  })
  lockedVertical = next.vertical
  position.value = { left: next.x, top: next.y }
  positioned.value = true
}

let resizeObserver: ResizeObserver | undefined
watch(objectKey, () => {
  lockedVertical = undefined
  lastAnchor = null
})
watch(() => props.anchor, anchor => {
  if (!anchor) {
    lockedVertical = undefined
    lastAnchor = null
    positioned.value = false
    return
  }
  const moved = !lastAnchor || Math.hypot(anchor.x - lastAnchor.x, anchor.y - lastAnchor.y) > 1
  lastAnchor = { x: anchor.x, y: anchor.y }
  updatePosition(moved)
}, { deep: true, flush: 'post' })
watch(target, next => {
  resizeObserver?.disconnect()
  if (next && resizeObserver) resizeObserver.observe(next)
  if (root.value && resizeObserver) resizeObserver.observe(root.value)
  void nextTick(() => updatePosition(true))
})
watch(root, next => {
  if (next && resizeObserver) resizeObserver.observe(next)
  if (next && props.anchor) updatePosition(false)
}, { flush: 'post' })
const onViewportChange = () => updatePosition(true)
const onResizeObserved = () => updatePosition(false)
onMounted(() => {
  document.addEventListener('keydown', closeOnEscape)
  document.addEventListener('pointerdown', onOutsidePointerDown, true)
  document.addEventListener('click', closeOnOutside)
  window.addEventListener('resize', onViewportChange)
  window.addEventListener('scroll', onViewportChange, true)
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(onResizeObserved)
    if (target.value) resizeObserver.observe(target.value)
    if (root.value) resizeObserver.observe(root.value)
  }
  void nextTick(() => updatePosition(false))
})
onBeforeUnmount(() => {
  document.removeEventListener('keydown', closeOnEscape)
  document.removeEventListener('pointerdown', onOutsidePointerDown, true)
  document.removeEventListener('click', closeOnOutside)
  window.removeEventListener('resize', onViewportChange)
  window.removeEventListener('scroll', onViewportChange, true)
  resizeObserver?.disconnect()
})
</script>

<template>
  <Teleport v-if="visible" :to="target || 'body'">
    <aside
      ref="root"
      class="object-preview-popover"
      :style="{ left: `${position.left}px`, top: `${position.top}px`, visibility: positioned ? 'visible' : 'hidden' }"
      role="dialog"
      @click.stop
      @pointerdown.stop
      @mousedown.stop
      @wheel.stop
    >
      <header class="object-preview-popover__header">
        <strong class="object-preview-popover__title">{{ object.name || object.id }}</strong>
        <button type="button" class="object-preview-popover__close" :aria-label="t('close')" :title="t('close')" @click="emit('close')">×</button>
      </header>
      <div class="object-preview-popover__body">
        <ObjectPreview :object="object" :project-id="projectId" :business-type-id="businessTypeId" @open="emit('open', $event)" />
      </div>
    </aside>
  </Teleport>
</template>

<style scoped>
.object-preview-popover { position:absolute; z-index:1000; display:flex; flex-direction:column; width:min(360px,calc(100vw - 24px)); max-width:360px; max-height:min(420px,calc(100vh - 24px)); overflow:hidden; border:1px solid var(--ant-color-border, var(--shell-border, var(--line, #e5e7eb))); border-radius:10px; background:var(--ant-color-bg-elevated, var(--bg-1, #ffffff)); color:var(--ant-color-text, var(--shell-ink-1, var(--ink-1, #1f2329))); box-shadow:0 12px 32px rgb(0 0 0 / 16%); }
.object-preview-popover__header { display:flex; align-items:center; justify-content:space-between; gap:8px; min-height:40px; padding:8px 12px; border-bottom:1px solid var(--ant-color-border-secondary, var(--shell-border, var(--line, #f0f0f0))); }
.object-preview-popover__title { flex:1 1 auto; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:14px; font-weight:600; }
.object-preview-popover__close { flex:none; width:24px; height:24px; padding:0; border:0; border-radius:4px; background:transparent; color:var(--ant-color-text-secondary, var(--shell-ink-2, var(--ink-3, #6b7280))); cursor:pointer; font-size:18px; line-height:20px; }
.object-preview-popover__close:hover { background:var(--ant-color-fill-tertiary, var(--shell-surface-hover, #f3f4f6)); color:var(--ant-color-text, var(--shell-ink-1, #1f2329)); }
.object-preview-popover__body { min-height:0; flex:1 1 auto; padding:12px; overflow:auto; overscroll-behavior:contain; }
</style>
