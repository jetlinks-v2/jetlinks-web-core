<script setup lang="ts">
import PageChrome from '@jetlinks-web-core/components/PageChrome/index.vue'
import SlantedTabs from '@jetlinks-web-core/components/SlantedTabs'
import NotificationRecord from './components/NotificationRecord/index.vue'
import { useStationMessage } from './useStationMessage'

defineProps<{ inlineTabs?: boolean }>()
const emit = defineEmits<{ (event: 'notification-settings'): void }>()
const {
  tabs, tabOptions, activeKey, activeGroup, hasProviders, loading, failed, operationFailed, markingAll,
  activeUnreadCount, load, selectCategory, requestedType, clearRequestedType, records, readAll,
} = useStationMessage()
</script>

<template>
  <div class="station-message" :class="{ 'station-message--inline': inlineTabs }">
    <component
      :is="inlineTabs ? 'div' : PageChrome"
      v-if="tabs.length"
      :class="{ 'station-message__header': inlineTabs }"
      :flush="inlineTabs ? undefined : true"
    >
      <SlantedTabs
        class="station-message__tabs"
        :active-key="activeKey"
        :options="tabOptions"
        @change="selectCategory"
      />
    </component>
    <slot v-else-if="loading" name="loading-tabs" />
    <div class="station-message__body">
      <a-alert v-if="failed" type="error" show-icon :message="$t('PersonalCenter.messagesFailed')">
        <template #action><a-button type="link" @click="load">{{ $t('AccountCenter.retry') }}</a-button></template>
      </a-alert>
      <a-alert v-if="operationFailed" type="error" show-icon :message="$t('PersonalCenter.messageOperationFailed')" />
      <slot v-if="loading && !tabs.length" name="loading"><a-spin /></slot>
      <NotificationRecord
        v-else-if="activeGroup"
        :key="activeGroup.key"
        ref="records"
        :category="activeGroup.key"
        :children="activeGroup.children"
        :requested-type="requestedType?.category === activeGroup.key ? requestedType : undefined"
        @type-filter-applied="clearRequestedType"
        @notification-settings="emit('notification-settings')"
      >
        <template v-if="$slots['loading-records']" #loading><slot name="loading-records" /></template>
        <template #actions>
          <j-permission-button
            class="station-message__read-all"
            shape="round"
            :type="activeUnreadCount === 0 ? 'default' : 'primary'"
            :aria-label="$t('PersonalCenter.messageAllRead')"
            :has-permission="true"
            :loading="markingAll"
            :disabled="!hasProviders"
            :pop-confirm="{ title: $t('PersonalCenter.messageAllReadConfirm'), onConfirm: readAll }"
          >
            <AIcon type="CheckOutlined" aria-hidden="true" />{{ $t('PersonalCenter.messageAllRead') }}
          </j-permission-button>
        </template>
      </NotificationRecord>
      <CloudEmpty v-else-if="!failed" />
    </div>
  </div>
</template>

<style scoped>
.station-message { width: 100%; min-width: 0; }
.station-message__body { display: flex; flex-direction: column; gap: var(--space-3); min-width: 0; }
.station-message--inline {
  --message-padding: var(--space-6);
  background: var(--bg);
  border: 0;
  border-radius: var(--r-6);
  box-shadow:none;
}
.station-message__header {
  --slanted-tabs-active-color: var(--text-color);
  --slanted-tabs-active-count-color: var(--shell-status-info-text);
  --slanted-tabs-active-count-bg: var(--shell-status-info-bg);
  --slanted-tabs-padding-inline: 0;
  --slanted-tabs-gap: var(--space-6);
  padding: var(--space-2) var(--message-padding) 0;
  border-bottom: 1px solid var(--line);
}
.station-message__tabs { --slanted-tabs-background: transparent; }
.station-message--inline .station-message__body { padding: var(--message-padding); }
.station-message__read-all {
  border-radius: var(--r-pill);
  background: var(--bg);
  box-shadow:none;
}
.station-message__read-all.ant-btn-primary:not(:disabled) {
  background: var(--shell-btn-primary-bg);
  color: var(--shell-btn-primary-ink);
  border-color: transparent;
}
@media (hover: hover) {
  .station-message__read-all.ant-btn-primary:not(:disabled):hover { background: var(--shell-btn-primary-hover); }
}
@media (max-width: 48rem) {
  .station-message--inline { --message-padding: var(--space-4); }
}
</style>
