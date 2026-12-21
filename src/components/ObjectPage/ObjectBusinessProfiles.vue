<script setup lang="ts">
import { nextTick, ref, toRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import ObjectBusinessProfileSection from './ObjectBusinessProfileSection.vue'
import { useObjectBusinessProfiles } from './useObjectBusinessProfiles'
import type { ObjectReference } from '../../object-capability/types'
import type { ObjectBusinessProfileSource } from '../../object-capability/business-profiles'
import { objectBusinessProfileKey } from '../../object-capability/business-profiles'

const props = withDefaults(defineProps<{ object: ObjectReference; source?: ObjectBusinessProfileSource; appearance?: 'card' | 'sections' }>(), { appearance: 'card' })
const emit = defineEmits<{ 'dirty-change': [dirty: boolean]; open: [object: ObjectReference] }>()
const { t } = useI18n({ useScope: 'local', messages: {
  zh: { empty:'暂无业务信息', retry:'重试', leave:'业务信息尚未保存，确定离开？', refreshFailed:'业务信息已保存，刷新失败，请重试刷新' },
  en: { empty:'No business profiles', retry:'Retry', leave:'Business profiles have unsaved changes. Leave?', refreshFailed:'Profile saved. Refresh failed; retry refreshing.' },
  ja: { empty:'業務情報はありません', retry:'再試行', leave:'未保存の業務情報があります。移動しますか？', refreshFailed:'保存済みですが、再読み込みに失敗しました。再試行してください。' },
} })
const { profiles, loading, error, refreshFailed, dirty, load, save, setDirty } = useObjectBusinessProfiles(toRef(props, 'object'), props.source)
const sections = ref<InstanceType<typeof ObjectBusinessProfileSection>[]>([])
watch(() => dirty.value.size > 0, value => emit('dirty-change', value))
async function beforeLeave() {
  for (const section of sections.value) if (await section.beforeLeave() === false) return false
  return !dirty.value.size || window.confirm(t('leave'))
}
async function refresh() {
  await load()
  await nextTick()
  for (const section of sections.value) section.refresh()
}
defineExpose({ refresh, beforeLeave })
</script>
<template>
  <a-spin :spinning="loading">
    <a-alert v-if="error" type="warning" show-icon :message="refreshFailed ? t('refreshFailed') : error" :description="refreshFailed ? error : undefined">
      <template #action><a-button type="link" @click="refresh">{{ t('retry') }}</a-button></template>
    </a-alert>
    <a-empty v-else-if="!loading && !profiles.length" :description="t('empty')" />
    <div class="object-business-profiles" :class="{ 'object-business-profiles--sections': appearance === 'sections' }">
      <slot name="applications" :profiles="profiles" />
      <ObjectBusinessProfileSection v-for="profile in profiles" :key="objectBusinessProfileKey(profile)" ref="sections" :profile="profile" :submit="save" :appearance="appearance"
        @dirty="setDirty(profile, $event)" @open="emit('open', $event)" />
    </div>
  </a-spin>
</template>
<style scoped>
.object-business-profiles { display:flex; flex-direction:column; gap:var(--space-4, 16px); min-width:0; }
.object-business-profiles--sections { gap:0; }
.object-business-profiles--sections > .object-business-profile + .object-business-profile { border-top:1px solid var(--line); }
</style>
