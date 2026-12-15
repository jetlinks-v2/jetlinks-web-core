<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import ContentPanel from '../ContentPanel/index.vue'
import EntityFormExtensions from '../../entity-form/EntityFormExtensions.vue'
import ObjectPageHost from './ObjectPageHost.vue'
import ObjectPageHeader from './ObjectPageHeader.vue'
import { bindEntityProperties } from '../../entity-form/model'
import { createMetadataForm } from '../Form/metadata'
import { useFormLocale } from '../Form/locale'
import { useObjectPageRegistry } from '../../object-capability/useObjectPageRegistry'
import { businessProfilePages } from '../../object-capability/pages'
import type { ObjectBusinessProfile, ObjectBusinessProfileSource } from '../../object-capability/business-profiles'
import { objectBusinessProfileKey } from '../../object-capability/business-profiles'
import type { ObjectReference } from '../../object-capability/types'
import type { FormValues } from '../Form/types'

const props = withDefaults(defineProps<{ profile: ObjectBusinessProfile; submit: (profile: ObjectBusinessProfile, patch: FormValues) => ReturnType<ObjectBusinessProfileSource['patch']>; appearance?: 'card' | 'sections' }>(), { appearance: 'card' })
const emit = defineEmits<{ dirty: [value: boolean]; open: [object: ObjectReference] }>()
const { t: formText } = useFormLocale()
const { t } = useI18n({ useScope: 'local', messages: {
  zh: { unavailable: '此业务视图来源暂不可用', missingPage: '此业务视图当前没有可用页面', conflict: '此业务视图存在多个页面贡献', leave: '此业务视图尚未保存，确定切换展示？' },
  en: { unavailable: 'This profile source is unavailable', missingPage: 'No page is available for this profile', conflict: 'Conflicting profile pages.', leave: 'This profile has unsaved changes. Switch view?' },
  ja: { unavailable: 'この業務ビューのソースは利用できません', missingPage: 'この業務ビューのページは利用できません', conflict: '業務ビューページが競合しています。', leave: '未保存の変更があります。表示を切り替えますか？' },
} })
const form = ref<InstanceType<typeof EntityFormExtensions>>()
const page = ref<InstanceType<typeof ObjectPageHost>>()
const dirty = ref(false), generic = ref(false), editingPage = ref<string>()
const registry = useObjectPageRegistry()
const candidates = computed(() => businessProfilePages(registry.value.values(), { objectType: props.profile.object.type,
  businessTypeId: props.profile.typeBinding?.businessTypeId, profile: { providerId: props.profile.providerId, profileKey: props.profile.profileKey } }))
const conflict = computed(() => candidates.value.length > 1)
// Only the active draft pins a renderer; clean views always resolve the current registry.
const pageRef = computed(() => generic.value ? undefined : dirty.value ? editingPage.value
  : candidates.value.length === 1 ? candidates.value[0].id : undefined)
const hasContent = computed(() => !props.profile.available || !props.profile.typeBinding || !!props.profile.typeBinding.properties.length || !!pageRef.value || candidates.value.length > 1)
const editor = computed(() => pageRef.value && !generic.value ? page.value : form.value)
function setDirty(value: boolean) {
  if (value && !dirty.value) editingPage.value = pageRef.value
  dirty.value = value
  if (!value) editingPage.value = undefined
  emit('dirty', value)
}
async function savePage(patch: FormValues) {
  if (conflict.value) throw new Error(t('conflict'))
  return props.submit(props.profile, patch)
}
async function fallback() {
  if (await page.value?.beforeLeave() === false || dirty.value && !window.confirm(t('leave'))) return
  generic.value = true; setDirty(false)
}
defineExpose({ beforeLeave: () => page.value?.beforeLeave() ?? true,
  refresh: () => { if (!dirty.value) page.value?.refresh() } })
const bindings = computed(() => bindEntityProperties(props.profile.typeBinding?.properties || [], objectBusinessProfileKey(props.profile)))
const access = computed(() => Object.fromEntries(bindings.value.map(binding => [binding.key,
  props.profile.typeBinding?.writeFields.includes(binding.property.id) ? 'write' as const : 'read' as const])))
async function submitFields(patch: FormValues) {
  const saved = await props.submit(props.profile, patch)
  return { values: createMetadataForm(bindings.value, saved.values, { access: access.value, message: formText }).values }
}
</script>
<template>
  <ContentPanel v-if="hasContent" :title="profile.name" :aria-label="profile.name" class="object-business-profile"
    :class="{ 'object-business-profile--section': appearance === 'sections' }" :bordered="appearance === 'card'" :background="appearance === 'card'" :padding="appearance === 'sections' ? 0 : undefined">
    <template #title><h2>{{ profile.name }}</h2></template>
    <template #titleRightRender>
      <div class="object-business-profile__tools">
      <ObjectPageHeader v-if="profile.available && pageRef && page?.headerItems?.length" :items="page.headerItems" :context="page.context" @open="emit('open', $event)" />
      <a-space v-if="dirty && (!pageRef || generic || page?.hasProfileActions)" class="object-business-profile__actions">
        <a-button type="text" :disabled="editor?.saving" @click="editor?.restore()">{{ formText('cancel') }}</a-button>
        <a-button type="primary" :loading="editor?.saving" :disabled="conflict && !!pageRef" @click="editor?.save()">{{ formText('save') }}</a-button>
      </a-space>
      </div>
    </template>
    <a-alert v-if="!profile.available" type="warning" show-icon :message="t('unavailable')" />
    <template v-else>
      <a-alert v-if="conflict && !generic" type="warning" show-icon :message="t('conflict')" />
      <ObjectPageHost v-if="pageRef" ref="page" :page-ref="pageRef" :object="profile.object" :business-type-id="profile.typeBinding?.businessTypeId" :active="!conflict" :show-header-items="false"
        :profile="{ profile, save: profile.typeBinding ? savePage : undefined }" @dirty-change="setDirty" @fallback="fallback" @open="emit('open', $event)" />
      <EntityFormExtensions v-else-if="profile.typeBinding" ref="form" :point="`entity:${profile.object.type}:information`" mode="update"
      :business-type-id="profile.typeBinding.businessTypeId" :context="{ subject: profile.object, application: { id: profile.id, businessTypeId: profile.typeBinding.businessTypeId, modelRevision: profile.typeBinding.modelRevision } }"
      :bindings="bindings" :values="profile.typeBinding.values" :access="access" :readonly="!profile.typeBinding.writeFields.length"
      :show-actions="false" hide-single-section-title field-layout="inline" :submit="submitFields" @dirty-change="setDirty" />
      <a-alert v-else type="warning" show-icon :message="t('missingPage')" />
    </template>
  </ContentPanel>
</template>
<style scoped>
.object-business-profile { min-width:0; height:auto; overflow:visible; }
.object-business-profile__tools { display:flex; align-items:center; flex-wrap:wrap; gap:var(--space-2); min-width:0; }
.object-business-profile--section { padding-block:var(--space-5); border-radius:0; }
h2 { display:flex; align-items:center; min-height:32px; margin:0; font:inherit; }
.object-business-profile--section h2 { font-size:var(--fs-16); }
@media (pointer:coarse), (max-width:600px) { h2, .object-business-profile__actions :deep(.ant-btn) { min-height:44px; } }
</style>
