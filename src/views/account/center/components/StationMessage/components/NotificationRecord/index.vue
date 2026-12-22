<script setup lang="ts">
import { ref } from 'vue'
import StatusTag from '@jetlinks-web-core/components/StatusTag/index.vue'
import ViewDialog from './components/ViewDialog.vue'
import { useNotificationRecords, type MessageFilterState, type MessageProvider } from './useNotificationRecords'
import type { MessageTypeRequest } from '../../useStationMessage'
const props = defineProps<{
  category: string
  children: MessageProvider[]
  savedFilter?: MessageFilterState
  requestedType?: MessageTypeRequest
}>()
const emit = defineEmits<{
  (event: 'filter-change', state: MessageFilterState): void
  (event: 'type-filter-applied', sequence: number): void
  (event: 'notification-settings'): void
}>()
const {
  locale, tableRef, rowClassName, selectedIds, markSelected, quickStateFilter, setQuickStateFilter, clearFilters,
  filterTerms, filterFields, typeFilterKey, onFilterChange, queryParams, updating, failed, listFailed, viewVisible, viewItem,
  columns, defaultParams, rowSelection, requestNotifications,
  titleOf, summaryOf, typeOf, stateOf, stateText, formatTime, refresh, toggleRead, view, confirmDetail,
} = useNotificationRecords(props, state => emit('filter-change', state), sequence => emit('type-filter-applied', sequence))
const initialLoading = ref(true)
let queryVersion = 0
async function requestWithLoading(params: Record<string, unknown>) {
  const version = ++queryVersion
  if (listFailed.value) initialLoading.value = true
  try {
    return await requestNotifications(params)
  } finally {
    if (version === queryVersion) initialLoading.value = false
  }
}
defineExpose({ refresh })
</script>

<template>
  <div class="notification-record-container" :lang="locale" :class="{ 'is-initial-loading': $slots.loading && initialLoading }">
    <a-alert v-if="failed" type="error" show-icon :message="$t('PersonalCenter.messageOperationFailed')" />
    <a-alert v-if="listFailed" type="error" show-icon :message="$t('PersonalCenter.messageListFailed')"><template #action><a-button type="link" @click="refresh">{{ $t('AccountCenter.retry') }}</a-button></template></a-alert>
    <j-pro-table ref="tableRef" row-key="id" mode="TABLE" :columns="columns" :request="$slots.loading ? requestWithLoading : requestNotifications"
      :params="queryParams" :default-params="defaultParams" :row-selection="rowSelection" :row-class-name="rowClassName"
      :alert-show="false" :body-style="{ padding: 0 }" :scroll="{ x: 820, y: false }">
      <template #headerLeftRender>
        <div class="notification-record-container__tools">
          <div class="notification-record-container__quick" role="group" :aria-label="$t('NotificationRecord.index.803553-7')">
            <button type="button" :aria-pressed="quickStateFilter === 'all'" @click="setQuickStateFilter('all')">
              {{ $t('PersonalCenter.messageAll') }}
            </button>
            <button type="button" :aria-pressed="quickStateFilter === 'unread'" @click="setQuickStateFilter('unread')">
              {{ $t('NotificationRecord.index.803553-8') }}
            </button>
          </div>
          <ConditionFilter
            v-model="filterTerms" class="notification-record-container__filter"
            :placeholder="$t('PersonalCenter.messageFilterPlaceholder')" :fields="filterFields"
            :common-fields="['message', typeFilterKey, 'state', 'notifyTime']" @change="onFilterChange"
          />
        </div>
        <div v-if="selectedIds.length" class="notification-record-container__batch" role="group"
          :aria-label="$t('PersonalCenter.messageSelected', { count: selectedIds.length })">
          <span aria-live="polite">{{ $t('PersonalCenter.messageSelected', { count: selectedIds.length }) }}</span>
          <a-button shape="round" size="small" :disabled="updating" @click="markSelected('_read')">
            {{ $t('NotificationRecord.index.803553-2') }}
          </a-button>
          <a-button shape="round" size="small" :disabled="updating" @click="markSelected('_unread')">
            {{ $t('NotificationRecord.index.803553-1') }}
          </a-button>
          <a-button type="text" shape="round" size="small" :disabled="updating" @click="selectedIds = []">
            {{ $t('PersonalCenter.messageClearSelection') }}
          </a-button>
        </div>
      </template>
      <template #headerRightRender><slot name="actions" /></template>
      <template #emptyText>
        <slot v-if="$slots.loading && initialLoading" name="loading" />
        <CloudEmpty v-else-if="!listFailed" type="compact"
          :heading="queryParams.terms.length
            ? $t(category === 'announcement' ? 'PersonalCenter.announcementNoResults' : 'PersonalCenter.notificationNoResults')
            : $t(category === 'announcement' ? 'PersonalCenter.announcementEmptyTitle' : 'PersonalCenter.notificationEmptyTitle')"
          :description="queryParams.terms.length ? '' : $t(category === 'announcement' ? 'PersonalCenter.announcementEmpty' : 'PersonalCenter.notificationEmpty')">
          <a-button v-if="queryParams.terms.length" shape="round" @click="clearFilters">
            {{ $t('PersonalCenter.messageResetFilter') }}
          </a-button>
          <a-button v-else-if="category === 'notification'" shape="round" @click="emit('notification-settings')">
            {{ $t('PersonalCenter.notifications') }}
          </a-button>
        </CloudEmpty>
      </template>
      <template #state="record">
        <StatusTag :status="stateOf(record) === 'unread' ? 'processing' : 'disabled'" :text="stateText(record)" />
      </template>
      <template #topicProvider="record">
        <span class="notification-record-container__type"><j-ellipsis>{{ typeOf(record) || $t('comm.table.empty') }}</j-ellipsis></span>
      </template>
      <template #message="record">
        <div class="notification-record-container__content">
          <button type="button" class="notification-record-container__title" @click="view(record)">
            <j-ellipsis>{{ titleOf(record) || $t('comm.table.empty') }}</j-ellipsis>
          </button>
          <span v-if="summaryOf(record)" class="notification-record-container__summary">
            <j-ellipsis>{{ summaryOf(record) }}</j-ellipsis>
          </span>
        </div>
      </template>
      <template #notifyTime="record"><span class="notification-record-container__time">{{ formatTime(record.notifyTime) }}</span></template>
      <template #action="record">
        <TableActions>
          <TableActionsItem common><a-button type="link" @click="view(record)">{{ $t('NotificationRecord.index.803553-3') }}</a-button></TableActionsItem>
          <TableActionsItem common v-if="stateOf(record) === 'read' || stateOf(record) === 'unread'">
            <a-button type="link" :disabled="updating" @click="toggleRead(record)">{{ $t(stateOf(record) === 'read' ? 'NotificationRecord.index.803553-1' : 'NotificationRecord.index.803553-2') }}</a-button>
          </TableActionsItem>
        </TableActions>
      </template>
    </j-pro-table>
    <ViewDialog v-if="viewVisible && viewItem" v-model:visible="viewVisible" :data="viewItem" :type="category" :confirm="confirmDetail" />
  </div>
</template>

<style scoped lang="less" src="./notificationRecord.less"></style>
