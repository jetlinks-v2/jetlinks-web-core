<template>
  <ContentPanel :title="t('PlatformSettings.appearance')" class="platform-card">
    <template v-if="mode === 'detail'" #titleRightRender>
      <PlatformSectionActions :editing="editing" :disabled="actionsDisabled" :no-permission="disabled" :saving="saving" @edit="start" @cancel="cancel" @save="save" />
    </template>
    <p class="platform-card__description">{{ t('PlatformSettings.appearanceHint') }}</p>
    <a-alert v-if="failure" type="error" show-icon :message="failure" />
    <div ref="root" class="appearance-content">
      <div class="appearance-fields" @mouseleave="active = ''">
        <PlatformSettingsFields group="appearance">
          <PlatformTextSetting key="title" v-bind="section" field-key="title" :label="t('PlatformSettings.name')" :hint="t('PlatformSettings.nameHint')" icon="TagOutlined" :active="active === 'title'" @mouseenter="active = 'title'" @focusin="active = 'title'" @change="change" />
          <PlatformLanguageSetting v-if="!hidden?.includes('languages')" key="languages" :value="section.readonly ? saved.languages : model.languages" :editing="!section.readonly" :disabled="controlsDisabled" @change="change({ languages: $event })" />
          <PlatformSettingRow v-for="item in images" :key="item.key" :field="item.key" :label="t(item.label)" :description="t(item.hint)" :icon="item.icon" :active="active === item.key" @mouseenter="active = item.key" @focusin="active = item.key">
            <template #action>
              <PlatformImageSetting :kind="item.key" :value="model[item.key]" :src="assets[item.key]" mode="form" :busy="busy || saving" :disabled="!editing || disabled" :submit="submit" @change="change" @busy-change="uploading(item.key, $event)" />
            </template>
          </PlatformSettingRow>
          <PlatformTextSetting key="showRecordNumber" v-bind="section" field-key="recordNumber" :label="t('PlatformSettings.record')" :hint="t('PlatformSettings.recordHint')" icon="SafetyCertificateOutlined" :active="active === 'recordNumber'" @mouseenter="active = 'recordNumber'" @focusin="active = 'recordNumber'" @change="change">
            <template #action>
              <span class="record-switch">
                <a-switch v-if="editing && !disabled" :checked="model.showRecordNumber" :disabled="controlsDisabled || !model.recordNumber.trim()" :aria-label="t('PlatformSettings.showRecord')" @change="change({ showRecordNumber: $event === true })" />
                <span v-else>{{ t(saved.showRecordNumber ? 'PlatformSettings.recordShown' : 'PlatformSettings.recordHidden') }}</span>
              </span>
            </template>
          </PlatformTextSetting>
        </PlatformSettingsFields>
      </div>
      <PlatformAppearancePreview :model="model" :assets="assets" :hidden="hidden || []" :active="active" @locate="locate" />
    </div>
  </ContentPanel>
</template>
<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import ContentPanel from '../ContentPanel/index.vue'
import PlatformSettingsFields from './PlatformSettingsFields'
import PlatformSettingRow from './PlatformSettingRow.vue'
import PlatformTextSetting from './PlatformTextSetting.vue'
import PlatformImageSetting from './PlatformImageSetting.vue'
import PlatformLanguageSetting from './PlatformLanguageSetting.vue'
import PlatformAppearancePreview from './PlatformAppearancePreview.vue'
import PlatformSectionActions from './PlatformSectionActions.vue'
import { usePlatformSettingsSection } from './usePlatformSettingsSection'
import { sectionProps } from './sectionProps'
import { BASIS_FORM_PAGE_CODE } from './fieldRegistry'
import { useAgentPageFields } from '../../layout/components/AiChat/useAgentPageFields'
import type { PropType } from 'vue'
import type { PlatformSettingKey, PlatformSettingsAssets, PlatformSettingsPatch } from './types'
const props = defineProps({ ...sectionProps, assets: { type: Object as PropType<PlatformSettingsAssets>, required: true } })
const emit = defineEmits<{ change: [patch: PlatformSettingsPatch]; uploading: [key: string, busy: boolean] }>()
const { t } = useI18n()
const active = ref('')
const root = ref<HTMLElement>()
const { editing, disabled: controlsDisabled, actionsDisabled, saving, failure, start, cancel, change, save, uploading } = usePlatformSettingsSection(
  props, 'front', patch => emit('change', patch), (key, busy) => emit('uploading', key, busy),
)
const section = computed(() => {
  const { assets, ...section } = props
  const readonly = !editing.value || !!props.disabled
  return { ...section, mode: readonly ? 'detail' as const : 'form' as const, readonly, disabled: controlsDisabled.value }
})
const images = [
  { key: 'logo', label: 'PlatformSettings.logo', hint: 'PlatformSettings.logoHint', icon: 'PictureOutlined' },
  { key: 'ico', label: 'PlatformSettings.icon', hint: 'PlatformSettings.iconHint', icon: 'LayoutOutlined' },
  { key: 'background', label: 'PlatformSettings.background', hint: 'PlatformSettings.backgroundHint', icon: 'DesktopOutlined' },
] as const
useAgentPageFields(BASIS_FORM_PAGE_CODE, () => {
  if (props.mode !== 'detail') return []
  const section = t('PlatformSettings.appearance')
  return [
    { key: 'title', label: 'PlatformSettings.name', hint: 'PlatformSettings.nameHint' },
    ...images,
  ].filter(field => !props.hidden?.includes(field.key)).map(field => ({
    section, name: t(field.label), description: t(field.hint), required: field.key === 'title',
  }))
})
function locate(key: PlatformSettingKey) {
  active.value = key
  const row = root.value?.querySelector<HTMLElement>(`[data-setting="${key}"]`)
  row?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  row?.querySelector<HTMLElement>('button, input, [tabindex="0"]')?.focus()
}
</script>
<style scoped lang="less">
.appearance-content {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
  gap: var(--space-4);
}

.appearance-fields {
  display: flex;
  flex-direction: column;
  min-width: 0;
  align-self: start;
  overflow: hidden;
}

.appearance-fields:has([data-setting="background"]) {
  align-self: stretch;
}

.appearance-fields :deep(.settings-row) {
  flex: none;
  padding: var(--space-4) var(--space-2);
}

.appearance-fields :deep([data-setting="background"]) {
  flex: 1;
}

.appearance-fields :deep([data-setting="background"] .settings-row__action) {
  align-self: stretch;
  width: 40%;
  min-width: 9rem;
  max-width: 24rem;
}

.appearance-fields :deep(.settings-row:hover), .appearance-fields :deep(.settings-row--active) {
  background: color-mix(in srgb, var(--shell-accent-sky-bg) 20%, var(--bg-elev));
}

.appearance-fields :deep(.settings-row__icon) {
  width: 2.375rem;
  height: 2.375rem;
  border-radius: var(--r-3);
  background: var(--shell-accent-sky-bg);
  color: var(--primary-color);
  font-size: var(--fs-20);
}

.appearance-fields :deep(.settings-row__label), .appearance-fields :deep(.inline-edit-field__label) {
  font-size: var(--fs-14);
}

.appearance-fields :deep(.inline-edit-field--detail .inline-edit-field__label) {
  color: var(--text-color);
}

.appearance-fields :deep(.settings-row__description), .appearance-fields :deep(.inline-edit-field__hint) {
  font-size: var(--fs-13);
  line-height: var(--lh-relaxed);
  color: var(--text-color-secondary);
}

.record-switch {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--fs-12);
}

@media (max-width: 64rem) {
  .appearance-content {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 48rem) {
  .appearance-fields :deep(.settings-row) {
    display: grid;
    grid-template-columns: 2.375rem minmax(0, 1fr);
    align-items: start;
    padding: var(--space-3) var(--space-4);
  }

  .appearance-fields :deep(.settings-row__action) {
    grid-column: 2;
    justify-content: flex-end;
    margin-left: 0;
  }

  .appearance-fields :deep([data-setting="background"] .settings-row__action) {
    justify-self: end;
    width: 9rem;
  }
}
</style>
