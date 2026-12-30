<template>
  <div v-if="!state.empty || !context.readonly" ref="toolbar" class="model-toolbar" :class="{'is-readonly':context.readonly}">
    <div v-if="!state.empty" class="model-search">
      <a-input :value="state.search" allow-clear :placeholder="t('ThingModelEditor.searchPlaceholder')" :aria-label="t('ThingModelEditor.searchPlaceholder')" @update:value="emit('search',$event)"><template #prefix><AIcon type="SearchOutlined" /></template></a-input>
      <span class="model-count" role="status">{{ state.filtering?t('ThingModelEditor.searchCount',{count:state.count,total:state.total}):t('ThingModelEditor.count',{count:state.total}) }}</span>
    </div>
    <div class="model-toolbar-actions">
      <span v-if="statusPill" class="model-status-pill" :class="`is-${statusPill.tone}`" role="status">
        <AIcon v-if="statusPill.spinning" type="LoadingOutlined" spin />
        <span v-else-if="statusPill.dot" class="model-status-dot" aria-hidden="true" />
        <span>{{ statusPill.text }}</span>
      </span>
      <a-button v-if="!state.empty && context.canAdd && !context.readonly" type="default" class="model-add" :disabled="state.saving" :aria-label="t(`ThingModelEditor.add.${context.kind}`)" @click="emit('add')"><template #icon><AIcon type="PlusOutlined" /></template><span class="model-add-full">{{ t(`ThingModelEditor.add.${context.kind}`) }}</span><span class="model-add-short">{{ t('ThingModelEditor.addShort') }}</span></a-button>
      <a-dropdown v-if="$slots['import-options'] && !context.readonly" :disabled="state.saving" :trigger="['click']">
        <a-button type="default" class="model-import" :disabled="state.saving" :aria-label="t('ThingModelEditor.import')" :title="t('ThingModelEditor.import')"><AIcon class="model-import-icon" type="ImportOutlined" /><span class="model-import-label">{{ t('ThingModelEditor.import') }}</span><AIcon type="DownOutlined" /></a-button>
        <template #overlay><a-menu><slot name="import-options" /></a-menu></template>
      </a-dropdown>
      <slot name="toolbar" :is-fullscreen="state.fullscreen" :toggle-fullscreen="()=>emit('fullscreen')" />
      <a-dropdown :trigger="['click']">
        <a-button type="default" :disabled="state.saving" :aria-label="t('ThingModelEditor.modelActions')"><template #icon><AIcon type="MoreOutlined" /></template></a-button>
        <template #overlay><a-menu>
          <a-menu-item v-if="context.kind==='properties' && context.canAdd && !context.readonly" :disabled="state.saving" @click="emit('addGroup')"><AIcon type="FolderAddOutlined" />{{ t('ThingModelEditor.addGroup') }}</a-menu-item>
          <slot name="more-options" />
          <a-menu-item @click="emit('fullscreen')"><AIcon :type="state.fullscreen?'FullscreenExitOutlined':'FullscreenOutlined'" />{{ t('ThingModelEditor.fullscreen') }}</a-menu-item>
          <a-menu-item @click="showKeyboardHelp"><AIcon type="QuestionCircleOutlined" />{{ t('ThingModelEditor.shortcuts') }}</a-menu-item>
        </a-menu></template>
      </a-dropdown>
      <a-button class="model-fullscreen" type="default" :aria-label="t('ThingModelEditor.fullscreen')" @click="emit('fullscreen')"><template #icon><AIcon :type="state.fullscreen?'FullscreenExitOutlined':'FullscreenOutlined'" /></template></a-button>
      <div v-if="!context.readonly && (!state.empty || state.dirty)" class="model-primary-action" data-editor-dismiss-ignore="true"><slot name="primary-action" /></div>
    </div>
  </div>
</template>
<script setup lang="ts">
import { computed, ref } from 'vue'
import { Modal } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import type { ThingModelContext, ThingModelSaveStatus } from './types'
const props = defineProps<{
  context: ThingModelContext
  state: {
    search: string
    count: number
    total: number
    filtering: boolean
    fullscreen: boolean
    empty: boolean
    dirty: boolean
    dirtyCount?: number
    errorCount?: number
    saving?: boolean
    saveStatus?: ThingModelSaveStatus
  }
}>()
const emit = defineEmits<{
  (event:'search',value:string):void
  (event:'add'|'addGroup'|'fullscreen'):void
}>()
const { t } = useI18n()
const toolbar = ref<HTMLElement>()
const statusPill = computed(() => {
  if (props.context.readonly || (props.state.empty && !props.state.dirty)) return undefined
  if (props.state.saving || props.state.saveStatus === 'saving') {
    return { tone: 'info', spinning: true, dot: false, text: t('ThingModelEditor.savingStatus') }
  }
  if ((props.state.errorCount || 0) > 0) {
    return { tone: 'error', spinning: false, dot: true, text: t('ThingModelEditor.pendingIssuesCount', { count: props.state.errorCount || 0 }) }
  }
  if (props.state.saveStatus === 'error') {
    return { tone: 'error', spinning: false, dot: true, text: t('ThingModelEditor.saveFailedPill') }
  }
  if (props.state.dirty) {
    const count = props.state.dirtyCount || 0
    return {
      tone: 'warning',
      spinning: false,
      dot: true,
      text: count > 0 ? t('ThingModelEditor.unsavedCount', { count }) : t('ThingModelEditor.unsaved'),
    }
  }
  if (props.state.saveStatus === 'saved') {
    return { tone: 'success', spinning: false, dot: true, text: t('ThingModelEditor.savedJustNow') }
  }
  return { tone: 'neutral', spinning: false, dot: false, text: t('ThingModelEditor.allSynced') }
})
function showKeyboardHelp() {
  Modal.info({title:t('ThingModelEditor.shortcuts'),content:t('ThingModelEditor.keyboardHelp'),
    getContainer:()=>toolbar.value?.ownerDocument.fullscreenElement as HTMLElement || toolbar.value?.ownerDocument.body || document.body})
}
</script>
<style scoped>
.model-toolbar {display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;min-width:0;container:model-toolbar / inline-size}
.model-search {display:flex;align-items:center;gap:8px;flex:1 1 260px;min-width:160px}
.model-search > :first-child {flex:1;min-width:0;max-width:300px}
.model-count {color:var(--text-color-muted,#8f8f8f);white-space:nowrap;font-size:12px;font-variant-numeric:tabular-nums}
.model-toolbar-actions {display:flex;align-items:center;flex-wrap:wrap;gap:6px;flex:none;margin-inline-start:auto}
.model-status-pill {display:inline-flex;align-items:center;gap:5px;height:24px;padding:0 10px;border-radius:var(--r-pill,999px);font-size:12px;font-weight:500;line-height:1;white-space:nowrap;font-variant-numeric:tabular-nums}
.model-status-dot {width:6px;height:6px;border-radius:50%;flex:none}
.model-status-pill.is-neutral {background:var(--bg-control,#f2f2f2);color:var(--text-color-secondary,#5d5d5d)}
.model-status-pill.is-warning {background:var(--warning-bg,#fff7ed);color:var(--warning,#b54708)}
.model-status-pill.is-warning .model-status-dot {background:#f79009}
.model-status-pill.is-error {background:var(--error-bg,#fef2f2);color:var(--error,#b91c1c)}
.model-status-pill.is-error .model-status-dot {background:#ef4444}
.model-status-pill.is-info {background:var(--color-link-soft,#eff6ff);color:var(--color-link-hover,#1d4ed8)}
.model-status-pill.is-success {background:var(--success-bg,#ecfdf3);color:var(--success,#067647)}
.model-status-pill.is-success .model-status-dot {background:#12b76a}
.model-toolbar :deep(.ant-btn) {height:32px;flex-shrink:0}
.model-toolbar :deep(.ant-btn-icon-only) {width:32px;padding:0}
.model-toolbar-actions > :deep(.ant-btn-icon-only) {padding:0}
.model-import :deep(.anticon:last-child) {font-size:10px}
.model-import-icon {display:none;font-size:14px}
.model-primary-action {display:inline-flex;align-items:center;gap:6px;padding-inline-start:6px;border-inline-start:1px solid var(--line,#ececec)}
.model-primary-action:empty {display:none}
.model-add-short {display:none}
@container thing-model (max-width:640px) {
  .model-search {flex-basis:100%;min-width:0}
  .model-search > :first-child {max-width:none}
  .model-toolbar-actions {justify-content:flex-end;max-width:100%}
  .model-add-full,.model-fullscreen {display:none}
  .model-add-short {display:inline}
  .model-toolbar.is-readonly {flex-wrap:nowrap}
  .is-readonly .model-search {flex-basis:0;min-width:0}
}
@container thing-model (max-width:400px) {.model-import-label {display:none}.model-import-icon {display:inline-block}}
</style>
