<template>
  <ContentPanel :title="t('PlatformSettings.address')" class="platform-card">
    <template v-if="mode === 'detail'" #titleRightRender>
      <PlatformSectionActions :editing="editing" :disabled="actionsDisabled" :no-permission="disabled" :saving="saving" @edit="start" @cancel="cancel" @save="save" />
    </template>
    <a-alert v-if="failure" type="error" show-icon :message="failure" />
    <PlatformTextSetting v-bind="section" class="base-path-setting" field-key="base-path" icon="GlobalOutlined" label="base-path" :hint="t('PlatformSettings.addressHint')" @change="change" />
  </ContentPanel>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import ContentPanel from '../ContentPanel/index.vue'
import PlatformSectionActions from './PlatformSectionActions.vue'
import PlatformTextSetting from './PlatformTextSetting.vue'
import { usePlatformSettingsSection } from './usePlatformSettingsSection'
import { sectionProps } from './sectionProps'
import type { PlatformSettingsPatch } from './types'

const props = defineProps(sectionProps)
const emit = defineEmits<{ change: [patch: PlatformSettingsPatch] }>()
const { t } = useI18n()
const { editing, disabled: controlsDisabled, actionsDisabled, saving, failure, start, cancel, change, save } = usePlatformSettingsSection(
  props, 'paths', patch => emit('change', patch),
)
const section = computed(() => {
  const readonly = !editing.value || !!props.disabled
  return { ...props, mode: readonly ? 'detail' as const : 'form' as const, readonly, disabled: controlsDisabled.value }
})
</script>
<style scoped lang="less">
.platform-card :deep(.settings-row__icon) {
  width: 2.375rem;
  height: 2.375rem;
  border-radius: var(--r-3);
  background: var(--shell-accent-sky-bg);
  color: var(--primary-color);
  font-size: var(--fs-20);
}

.base-path-setting :deep(.inline-edit-field--detail .inline-edit-field__label) {
  color: var(--text-color);
}

.base-path-setting :deep(.inline-edit-field__hint) {
  font-size: var(--fs-13);
  line-height: var(--lh-relaxed);
  color: var(--text-color-secondary);
  white-space: pre-line;
}

.base-path-setting :deep(.inline-edit-field__editor) {
  max-width: 40rem;
}
</style>
