<template>
  <div class="platform-settings" :aria-busy="loading">
    <PlatformSettingsSkeleton v-if="loading" :hidden="hidden" />
    <a-result v-else-if="error" status="error" :title="error"><template #extra><a-button @click="emit('reload')">{{ t('PlatformSettings.retry') }}</a-button></template></a-result>
    <template v-else>
      <a-alert v-if="warning" type="warning" show-icon :message="warning"><template #action><a-button size="small" :disabled="busy" @click="emit('reload')">{{ t('PlatformSettings.refresh') }}</a-button></template></a-alert>
      <PlatformAppearanceSection v-bind="section" :assets="assets" @change="emit('change', $event)" @uploading="(key, busy) => emit('uploading', key, busy)" />
      <PlatformMapSection v-bind="section" @change="emit('change', $event)" />
      <PlatformSettingsFields group="address">
        <PlatformAddressSection v-if="!hidden?.includes('base-path')" key="base-path" v-bind="section" @change="emit('change', $event)" />
      </PlatformSettingsFields>
      <slot />
    </template>
  </div>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import PlatformSettingsFields from './PlatformSettingsFields'
import PlatformSettingsSkeleton from './PlatformSettingsSkeleton.vue'
import PlatformAppearanceSection from './PlatformAppearanceSection.vue'
import PlatformMapSection from './PlatformMapSection.vue'
import PlatformAddressSection from './PlatformAddressSection.vue'
import { sectionProps } from './sectionProps'
import type { PropType } from 'vue'
import type { PlatformSettingsAssets, PlatformSettingsPatch } from './types'
const props = defineProps({ ...sectionProps, assets: { type: Object as PropType<PlatformSettingsAssets>, required: true }, loading: Boolean, error: String, warning: String })
const emit = defineEmits<{ change: [patch: PlatformSettingsPatch]; reload: []; uploading: [key: string, busy: boolean] }>()
const { t } = useI18n()
const section = computed(() => ({ model: props.model, saved: props.saved, mode: props.mode, busy: props.busy, disabled: props.disabled, errors: props.errors, hidden: props.hidden, submit: props.submit }))
</script>
<style scoped lang="less">
.platform-settings {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: var(--space-4);
}

.platform-settings :deep(.platform-card) {
  height: auto;
  min-width: 0;
  flex: none;
  overflow: visible;
}

.platform-settings :deep(.platform-card > .content-panel__header) {
  flex-wrap: wrap;
  gap: var(--space-3);
}

.platform-settings :deep(.platform-card__description) {
  margin: 0 0 var(--space-3);
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  line-height: 1.7;
}

:root[data-project-shell-theme="wq1"] .platform-settings :deep(.platform-card) {
  border: 1px solid var(--line);
  background: var(--shell-surface-subtle);
  box-shadow: none;
  backdrop-filter: none;
}
</style>
