<script setup lang="ts">
import { computed, onErrorCaptured, ref, watch } from 'vue'
import { useObjectPresentationContext } from '../../object-capability/useObjectPresentationContext'
import { useI18n } from 'vue-i18n'
import { useObjectPageRegistry } from '../../object-capability/useObjectPageRegistry'
import { objectPageApplies } from '../../object-capability/pages'
import ObjectPageHeader from './ObjectPageHeader.vue'
import type { ObjectReference } from '../../object-capability/types'
import type { ObjectPageHandle, ObjectPageProps } from '../../types/object-page'
import type { ObjectBusinessProfilePageContext } from '../../object-capability/business-profiles'

const props = withDefaults(defineProps<{ pageRef: string; object: ObjectReference; businessTypeId?: string; parameters?: Record<string, unknown>; active?: boolean; preview?: boolean; profile?: ObjectBusinessProfilePageContext; showHeaderItems?: boolean }>(), { active: true, preview: false, showHeaderItems: true })
const emit = defineEmits<{ open: [object: ObjectReference]; fallback: []; 'dirty-change': [dirty: boolean] }>()
const presentation = useObjectPresentationContext(() => ({ object: props.object, businessTypeId: props.businessTypeId, active: props.active, preview: props.preview }))
const { t } = useI18n({ useScope: 'local', messages: {
  zh: { unavailable: '此业务页面当前不可用', failed: '页面加载失败，请重试', retry: '重试', fallback: '使用通用概览' },
  en: { unavailable: 'This business page is currently unavailable', failed: 'The page could not be loaded', retry: 'Retry', fallback: 'Use generic overview' },
  ja: { unavailable: 'この業務ページは現在利用できません', failed: 'ページを読み込めませんでした', retry: '再試行', fallback: '標準概要を表示' },
} })
const registry = useObjectPageRegistry()
const page = computed(() => registry.value.get(props.pageRef))
const available = computed(() => !!page.value && objectPageApplies(page.value, { objectType: props.object.type, businessTypeId: props.businessTypeId,
  profile: props.profile && { providerId: props.profile.profile.providerId, profileKey: props.profile.profile.profileKey } }))
const canFallback = computed(() => !props.profile || !!props.profile.profile.typeBinding)
const child = ref<ObjectPageHandle>(), failed = ref(false), attempt = ref(0), refreshKey = ref(0)
const context = computed<ObjectPageProps>(() => ({ object: props.object, businessTypeId: props.businessTypeId, parameters: props.parameters || {},
  active: presentation.value.active !== false, preview: !!(presentation.value.preview || presentation.value.readonly),
  refreshKey: refreshKey.value, profile: props.profile }))
const headerItems = computed(() => available.value && !failed.value ? page.value?.headerItems || [] : [])
const identity = computed(() => JSON.stringify([props.pageRef, props.object.type, props.object.id, props.businessTypeId]))
watch([identity, () => page.value?.component], () => { failed.value = false; attempt.value = 0; refreshKey.value = 0 })
onErrorCaptured(() => { failed.value = true; return false })
function retry() { failed.value = false; attempt.value++ }
async function beforeLeave() { return (await child.value?.beforeLeave?.()) !== false }
function refresh() { if (failed.value) retry(); else refreshKey.value++ }
defineExpose({ beforeLeave, refresh, context, headerItems, save: () => child.value?.save?.(), restore: () => child.value?.restore?.(),
  saving: computed(() => child.value?.saving ?? false), hasProfileActions: computed(() => !!child.value?.save && !!child.value?.restore) })
</script>
<template>
  <section class="object-page-host">
    <ObjectPageHeader v-if="showHeaderItems && headerItems.length" :items="headerItems" :context="context" @open="!context.preview && context.active && emit('open', $event)" />
    <template v-if="!available || failed">
    <slot name="unavailable" />
    <a-alert type="warning" show-icon :message="t(failed ? 'failed' : 'unavailable')">
      <template #action><a-space><a-button v-if="failed" type="link" @click="retry">{{ t('retry') }}</a-button><a-button v-if="context.active && !context.preview && canFallback" type="link" @click="emit('fallback')">{{ t('fallback') }}</a-button></a-space></template>
    </a-alert>
    </template>
    <Suspense v-else :key="`${identity}:${attempt}`">
      <component ref="child" :is="page!.component" v-bind="context" @open="!context.preview && context.active && emit('open', $event)" @dirty-change="emit('dirty-change', $event)" />
      <template #fallback><a-skeleton active :paragraph="{ rows: 4 }" /></template>
    </Suspense>
  </section>
</template>
<style scoped>
.object-page-host { min-width:0; min-height:0; height:100%; overflow:auto; overscroll-behavior:contain; }
.object-page-host > :deep(.object-page-header) { margin-bottom:var(--space-4); }
</style>
