<script setup lang="ts">
import { computed, onErrorCaptured, onScopeDispose, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { objectPresentation } from '../../object-capability/presentations'
import { useObjectPresentationContext } from '../../object-capability/useObjectPresentationContext'
import { useObjectPresentationRegistry } from '../../object-capability/useObjectPresentationRegistry'
import type { ObjectReference } from '../../object-capability/types'
import type { ObjectPreviewProps } from '../../types/object-presentation'

const props = withDefaults(defineProps<{
  object: ObjectReference
  projectId?: string
  businessTypeId?: string
}>(), { projectId: undefined, businessTypeId: undefined })

const emit = defineEmits<{ open: [object: ObjectReference] }>()
const { t } = useI18n({ useScope: 'local', messages: {
  zh: {
    type: '对象类型', id: '对象 ID', unavailable: '该对象暂无预览', failed: '预览暂时不可用',
    open: '查看详情', retry: '重试', loading: '正在加载预览',
  },
  en: {
    type: 'Object type', id: 'Object ID', unavailable: 'No preview is available for this object',
    failed: 'The preview is temporarily unavailable', open: 'Open details', retry: 'Retry', loading: 'Loading preview',
  },
  ja: {
    type: 'オブジェクト種別', id: 'オブジェクト ID', unavailable: 'このオブジェクトのプレビューはありません',
    failed: 'プレビューを利用できません', open: '詳細を開く', retry: '再試行', loading: 'プレビューを読み込み中',
  },
} })

const context = useObjectPresentationContext(() => ({
  object: props.object,
  businessTypeId: props.businessTypeId,
  active: true,
  preview: true,
  readonly: true,
}))
const registry = useObjectPresentationRegistry(() => context.value.businessTypeId)
const identity = computed(() => `${props.object.type}:${props.object.id}:${props.businessTypeId || ''}`)
const presentation = computed(() => {
  const direct = objectPresentation(props.object.type, registry.value)
  // Space passes a business type only for a facility-classified managed object.
  // Keep the source object type in the reference while resolving the facility
  // renderer through the explicit business-type context. Unclassified managed
  // objects still use the generic fallback because they have no category.
  return direct || (props.object.type === 'managed-object' && props.businessTypeId
    ? objectPresentation('facility', registry.value)
    : undefined)
})
const component = computed(() => presentation.value?.preview?.component)
const controller = ref<AbortController>()
const failed = ref(false)
const loading = ref(false)
const attempt = ref(0)

function reset() {
  controller.value?.abort()
  const next = new AbortController()
  controller.value = next
  failed.value = false
  loading.value = !!component.value
  attempt.value++
}

watch(identity, reset, { immediate: true })
watch(component, () => {
  if (component.value) reset()
  else loading.value = false
})
onScopeDispose(() => controller.value?.abort())

onErrorCaptured(() => {
  failed.value = true
  loading.value = false
  return false
})

const previewProps = computed<ObjectPreviewProps>(() => ({
  object: props.object,
  signal: controller.value?.signal || new AbortController().signal,
  projectId: props.projectId,
}))

function openDetails() {
  const object = props.object
  const target = Object.assign({} as { id: string; [key: string]: unknown }, object)
  try {
    const open = presentation.value?.open as ((object: { id: string; [key: string]: unknown }) => unknown) | undefined
    const result = open?.(target)
    if (result && typeof (result as Promise<unknown>).catch === 'function') void (result as Promise<unknown>).catch(() => undefined)
  } finally {
    emit('open', object)
  }
}

function onPending() { loading.value = true }
function onResolved() { loading.value = false }
function retry() {
  if (!component.value) return
  reset()
}
</script>

<template>
  <section class="object-preview" :aria-busy="loading">
    <template v-if="component && !failed">
      <Suspense :key="`${identity}:${attempt}`" @pending="onPending" @resolve="onResolved">
        <component :is="component" v-bind="previewProps" />
        <template #fallback>
          <div class="object-preview__skeleton-block" role="status" :aria-label="t('loading')">
            <div class="object-preview__skeleton-row">
              <span class="object-preview__skeleton object-preview__skeleton--label" />
              <span class="object-preview__skeleton object-preview__skeleton--pill" />
            </div>
            <div class="object-preview__skeleton-divider" />
            <div class="object-preview__skeleton-row">
              <span class="object-preview__skeleton object-preview__skeleton--label" />
              <span class="object-preview__skeleton object-preview__skeleton--value" />
            </div>
            <div class="object-preview__skeleton-row">
              <span class="object-preview__skeleton object-preview__skeleton--label" />
              <span class="object-preview__skeleton object-preview__skeleton--short" />
            </div>
            <div class="object-preview__skeleton-card" />
          </div>
        </template>
      </Suspense>
    </template>
    <template v-else>
      <div class="object-preview__state" :role="failed ? 'alert' : 'status'">
        <strong>{{ object.name || object.id }}</strong>
        <span>{{ t(failed ? 'failed' : 'unavailable') }}</span>
      </div>
      <dl class="object-preview__basic">
        <div><dt>{{ t('type') }}</dt><dd>{{ object.type }}</dd></div>
        <div><dt>{{ t('id') }}</dt><dd>{{ object.id }}</dd></div>
      </dl>
      <div class="object-preview__actions">
        <button v-if="failed && component" type="button" class="object-preview__link" @click="retry">{{ t('retry') }}</button>
        <button v-if="presentation?.open" type="button" class="object-preview__link" @click="openDetails">{{ t('open') }}</button>
      </div>
    </template>
  </section>
</template>

<style scoped>
.object-preview { min-width:0; color:var(--ant-color-text, var(--ink-1)); }
.object-preview__state { display:flex; flex-direction:column; gap:4px; padding:4px 0 10px; }
.object-preview__state > span { color:var(--ant-color-text-secondary, var(--ink-3)); font-size:12px; }
.object-preview__basic { display:grid; gap:6px; margin:0; }
.object-preview__basic > div { display:grid; grid-template-columns:minmax(72px,auto) minmax(0,1fr); gap:8px; }
.object-preview__basic dt { color:var(--ant-color-text-secondary, var(--ink-3)); }
.object-preview__basic dd { margin:0; min-width:0; overflow-wrap:anywhere; }
.object-preview__actions { display:flex; gap:8px; margin-top:12px; }
.object-preview__link { padding:0; border:0; background:transparent; color:var(--ant-color-primary, var(--accent)); cursor:pointer; font:inherit; }
.object-preview__link:hover { text-decoration:underline; }
.object-preview__skeleton-block { display:grid; gap:10px; }
.object-preview__skeleton-row { display:flex; align-items:center; justify-content:space-between; gap:12px; min-height:20px; }
.object-preview__skeleton-divider { height:1px; background:var(--ant-color-border-secondary, var(--line, #f0f0f0)); }
.object-preview__skeleton-card { height:40px; border-radius:6px; background:linear-gradient(90deg, rgba(148,163,184,.14) 25%, rgba(148,163,184,.24) 50%, rgba(148,163,184,.14) 75%); background-size:200% 100%; animation:object-preview-shimmer 1.2s ease-in-out infinite; }
.object-preview__skeleton { display:inline-block; height:13px; border-radius:4px; background:linear-gradient(90deg, rgba(148,163,184,.16) 25%, rgba(148,163,184,.28) 50%, rgba(148,163,184,.16) 75%); background-size:200% 100%; animation:object-preview-shimmer 1.2s ease-in-out infinite; }
.object-preview__skeleton--label { width:56px; }
.object-preview__skeleton--pill { width:44px; height:18px; border-radius:999px; }
.object-preview__skeleton--value { width:128px; }
.object-preview__skeleton--short { width:84px; }
@keyframes object-preview-shimmer { from { background-position:200% 0; } to { background-position:-200% 0; } }
@media (prefers-reduced-motion: reduce) { .object-preview__skeleton, .object-preview__skeleton-card { animation:none; } }
</style>
