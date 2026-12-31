<template>
  <ConfigProvider component-size="middle" :auto-insert-space-in-button="false" :get-popup-container="popupContainer" :theme="{components:{Collapse:{colorFillAlter:'var(--bg-subtle,#f9f9f9)',paddingSM:4,padding:8,lineHeight:2,borderRadiusLG:12}}}">
  <section ref="root" class="thing-model-editor" :class="{'is-readonly':!sortable,'is-tag':context.kind==='tags','is-dragging-items':dragging==='item','is-dragging-groups':dragging==='group','is-saving':saving}" :data-kind="context.kind" @keydown="onKeydown">
    <ThingModelToolbar :context="context" :state="{search,count:matchedRows.size,total:rows.length,filtering,fullscreen:isFullscreen,empty:!rows.length&&!groups.length,dirty:editor.dirty.value,dirtyCount:dirtyCount,errorCount:validationSummary.itemCount,saving:!!saving,saveStatus:saveStatus||'idle'}" @search="search=$event" @add="add()" @add-group="createGroup" @fullscreen="toggle">
      <template v-if="$slots.toolbar" #toolbar="slotProps"><slot name="toolbar" v-bind="slotProps" /></template>
      <template v-if="$slots['primary-action']" #primary-action><slot name="primary-action" /></template>
      <template v-if="$slots['import-options']" #import-options><slot name="import-options" /></template>
      <template v-if="$slots['more-options']" #more-options><slot name="more-options" /></template>
    </ThingModelToolbar>
    <div v-if="validationSummary.itemCount" class="model-validation-banner" role="alert" data-editor-dismiss-ignore="true">
      <div class="model-validation-banner__main">
        <AIcon type="ExclamationCircleOutlined" class="model-validation-banner__icon" aria-hidden="true" />
        <span class="model-validation-banner__title">{{ t('ThingModelEditor.validationSummary', { items: validationSummary.itemCount, issues: validationSummary.issueCount }) }}</span>
        <div class="model-validation-banner__chips">
          <button
            v-for="(entry, idx) in validationSummary.items"
            :key="entry.key"
            type="button"
            class="model-issue-chip"
            :class="{ 'is-current': active === entry.key }"
            @click="jumpToError(idx)"
          >
            {{ idx + 1 }}. {{ entry.label }}（{{ t('ThingModelEditor.issueCountShort', { count: entry.count }) }}）
          </button>
        </div>
      </div>
      <div v-if="validationSummary.items.length > 1" class="model-validation-banner__actions">
        <button type="button" class="model-validation-next" @click="jumpNextError">{{ t('ThingModelEditor.nextIssue') }}</button>
      </div>
    </div>
    <a-alert v-if="incoming" type="warning" show-icon :message="t('ThingModelEditor.externalChange')" data-editor-dismiss-ignore="true"><template #action><a-button size="small" @click="discard">{{ t('ThingModelEditor.reload') }}</a-button></template></a-alert>
    <CloudEmpty v-if="!rows.length && !groups.length" class="model-empty" :heading="t(`ThingModelEditor.empty.${context.kind}.title`)" :description="t(`ThingModelEditor.empty.${context.kind}.body`)">
      <a-button v-if="context.canAdd && !context.readonly" type="primary" :disabled="saving" @click="add()">{{ t(`ThingModelEditor.add.${context.kind}`) }}</a-button>
    </CloudEmpty>
    <div v-if="rows.length || groups.length" class="model-list">
    <VueDraggable v-model="groups" :disabled="!sortable || filtering || saving" draggable=".model-group" handle=".group-drag" filter=".is-inherited-group" ghost-class="model-group-ghost" chosen-class="model-group-chosen" :prevent-on-filter="false" :animation="160" @start="startGroupDrag" @end="finishDrag">
      <section v-for="group in groups" v-show="!filtering || group.items.some(item=>matchedRows.has(item))" :key="group.id" class="model-group" :class="{'is-inherited-group':group.inherited}">
        <ThingModelGroup :group="group" :context="context" :state="{grouped,expanded:expanded.includes(group.id),filtering,sortable:sortable&&!saving,editable:!saving&&(group.items.length?group.items.every(canEdit):context.canAdd),editRequest:!filtering&&editGroupId===group.id?groupEditRequest:0}" @toggle="toggleGroup(group.id)" @rename="(name,messages)=>renameGroup(group,name,messages)" @add="add(group.id)" @remove="confirmRemoveGroup(group)" @move="moveGroupByKeyboard(group,$event)">
          <VueDraggable v-model="group.items" class="model-rows" :class="{'is-empty':!group.items.length}" :group="{name:dragScope}" draggable=".model-row-shell" handle=".row-drag" filter=".is-locked" ghost-class="model-drag-ghost" chosen-class="model-drag-chosen" drag-class="model-drag-moving" :prevent-on-filter="false" :disabled="!sortable || filtering || saving" :animation="160" @start="startDrag" @end="finishDrag">
            <div v-for="item in group.items" :key="keyFor(item)" v-row-viewport="keyFor(item)" v-show="!filtering || matchedRows.has(item)" v-memo="[item,indexFor(item),context,shouldMount(item),active===keyFor(item),active===keyFor(item) && activeFocus,active===keyFor(item) && editRequest,isItemDirty(item),!!saving,saveStatus,visited.has(keyFor(item)),canEdit(item),isExisting(item),sortable,filtering,matchedRows.has(item),rowFieldErrors.get(indexFor(item))]" class="model-row-shell" :class="{'is-locked':!canEdit(item)||saving,'is-editing':active===keyFor(item) && !(context.kind==='functions'&&(isFunctionFragmentFocus(activeFocus)||activeFocus==='source'))}" :data-model-key="keyFor(item)" @focusin="focusRow(item)">
            <ThingModelRow v-if="shouldMount(item)" :state="rowState(item)" :context="context" @open="open(item,$event)" @keydown="onKeydown" @close="close" @star="star(item)" @copy="copy(item)" @remove="confirmRemove(item)" @restore="restoreItem(item)" @clear-error="removeFieldError($event)" @move="!filtering && !saving && moveByKeyboard(item,$event)">
              <template #type="{active}"><slot name="type" :record="item" :index="indexFor(item)" :editable="canEdit(item)" :editing="controlEditing(item,active)" :open="()=>open(item,'type')"><ModelItemControls field="type" :record="item" :index="indexFor(item)" :context="context" :editable="canEdit(item)" :editing="controlEditing(item,active)" @open="open(item,'type')" /></slot></template>
              <template #source="{expanded,active}"><slot name="source" :record="item" :index="indexFor(item)" :editable="canEdit(item)" :editing="sourceEditing(item,expanded,active)" :open="()=>open(item,'source')"><div class="model-source-control"><ModelItemControls field="source" :record="item" :index="indexFor(item)" :context="context" :editable="canEdit(item)" :editing="sourceEditing(item,expanded,active)" @open="open(item,'source')" /></div></slot></template>
              <template #actions><slot name="actions" :record="item" /></template>
              <template #extension-settings="{actionsTarget,statusTarget,identifierEditing,onExtensionEditing}"><slot name="extension-settings" :record="item" :editable="canEdit(item)" :actions-target="actionsTarget" :status-target="statusTarget" :identifier-editing="identifierEditing" :on-extension-editing="onExtensionEditing" :register="(validate:()=>Promise<unknown>)=>register(keyFor(item),validate)" :saving="!!saving" /></template>
              <slot :record="item" :index="indexFor(item)" :editable="canEdit(item)" :editing="editing(item)" :register="(validate:()=>Promise<unknown>)=>register(keyFor(item),validate)"><ModelItemFields :record="item" :index="indexFor(item)" :context="context" :editable="canEdit(item)" :editing="editing(item)" :register="(validate:()=>Promise<unknown>)=>register(keyFor(item),validate)" @focus="activeFocus=$event"><template #source-settings><slot name="source-settings" :record="item" /></template></ModelItemFields></slot>
            </ThingModelRow>
            </div>
            <div v-if="!group.items.length && !filtering" class="model-drop">{{ t('ThingModelEditor.drop') }}</div>
          </VueDraggable>
        </ThingModelGroup>
      </section>
    </VueDraggable>
    <div v-if="filtering && !matchedRows.size" class="model-no-results"><p>{{ t('ThingModelEditor.noResults') }}</p><a-button @click="search=''">{{ t('ThingModelEditor.clearSearch') }}</a-button></div>
    </div>
  </section>
  </ConfigProvider>
</template>
<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { refDebounced } from '@vueuse/core'
import { useI18n } from 'vue-i18n'
import { Modal, ConfigProvider } from 'ant-design-vue'
import { VueDraggable } from 'vue-draggable-plus'
import CloudEmpty from '../../CloudEmpty/index.vue'
import ThingModelGroup from './ThingModelGroup.vue'
import ThingModelRow from './ThingModelRow.vue'
import ThingModelToolbar from './ThingModelToolbar.vue'
import ModelItemControls from './ModelItemControls.vue'
import ModelItemFields from './ModelItemFields.vue'
import { useThingModelEditor } from './useThingModelEditor'
import { matchesModelSearch,isFunctionFragmentFocus } from './model'
import { useModelRowViewport } from './useModelRowViewport'
import type { ThingModelColumn, ThingModelContext, ThingModelItem, ThingModelGroup as ModelGroup, ThingModelSaveStatus } from './types'
const props = defineProps<{ dataSource: ThingModelItem[]; columns?: ThingModelColumn[]; context: ThingModelContext; saving?: boolean; saveStatus?: ThingModelSaveStatus }>()
const emit = defineEmits<{ (event: 'update:dataSource', value: ThingModelItem[]): void; (event: 'change' | 'save'): void }>()
const { t } = useI18n(),
  dragScope = `thing-model-${useId()}`
const dragging = ref<'item'|'group'|''>('')
const editor = useThingModelEditor(props, {
  update: (value) => emit('update:dataSource', value),
  change: () => emit('change'),
  save: () => emit('save'),
})
const {
  root,
  width,
  groups,
  rows,
  active,
  activeFocus,
  editRequest,
  expanded,
  visited,
  errors,
  incoming,
  dirtyCount,
  isItemDirty,
  validationSummary,
  grouped,
  sortable,
  isFullscreen,
  toggle,
  keyFor,
  canEdit,
  isExisting,
  open,
  close,
  add,
  remove,
  restoreItem,
  copy,
  star,
  syncGroups,
  addGroup,
  renameGroup,
  removeGroup,
  moveByKeyboard,
  moveGroupByKeyboard,
  onKeydown,
  register,
  validate,
  jumpToError,
  jumpNextError,
  removeFieldError,
  accept,
  discard,
} = editor
const editGroupId=ref<string>(),groupEditRequest=ref(0)
function createGroup(){if(props.saving)return;close();search.value='';const group=addGroup(t('ThingModelEditor.newGroup'));if(group){editGroupId.value=group.id;groupEditRequest.value++}}
function popupContainer(trigger?: HTMLElement) {
  const document = trigger?.ownerDocument || root.value?.ownerDocument
  return (document?.fullscreenElement || document?.body || window.document.body) as HTMLElement
}
const indexByRow = computed(() => new Map(rows.value.map((item, index) => [item, index])))
const indexFor = (item: ThingModelItem) => indexByRow.value.get(item)!
const rowFieldErrors = computed(() => {
  const result = new Map<number, Record<string, string>>()
  for (const [name, message] of Object.entries(errors.value)) {
    if (!message) continue
    const dash = name.indexOf('-')
    if (dash < 0) continue
    const index = Number(name.slice(0, dash))
    const field = name.slice(dash + 1)
    if (!Number.isInteger(index)) continue
    const next = result.get(index) || {}
    next[field] = message
    result.set(index, next)
  }
  return result
})
const { rowViewport: vRowViewport, isVisible, resetHeights } = useModelRowViewport(
  () => `${props.context.scope}:${props.context.kind}`
)
watch(width, resetHeights)
// shortcut: keep visited editors mounted for local drafts; virtualize them once those drafts have an external owner.
const shouldMount = (item: ThingModelItem) => isVisible(keyFor(item)) || visited.value.has(keyFor(item))
const search = ref('')
const debouncedSearch = refDebounced(search, 250)
const query = computed(() => search.value ? debouncedSearch.value.trim() : '')
const filtering = computed(() => !!query.value)
const matchedRows = computed(() => new Set(rows.value.filter(item => matchesModelSearch(item, query.value))))
watch(query, () => {
  if (active.value && !rows.value.some(item => keyFor(item) === active.value && matchedRows.value.has(item))) close()
})
watch(() => [props.context.scope, props.context.kind], () => { search.value = '' })
watch(active, key => {
  if (key && rows.value.some(item => keyFor(item) === key && !matchedRows.value.has(item))) search.value = ''
})
function startDrag(event: {item: HTMLElement}) {
  if (props.saving) return
  dragging.value = 'item'
  close()
  const key = event.item.dataset.modelKey
  if (key) visited.value.add(key)
}
function startGroupDrag() { if (props.saving) return; dragging.value = 'group'; close() }
function finishDrag() { syncGroups(); dragging.value = '' }
function focusRow(item: ThingModelItem) {
  if (props.saving) return
  const key = keyFor(item)
  visited.value.add(key)
  if (active.value && active.value !== key) close()
}
function toggleGroup(id: string) {
  expanded.value = expanded.value.includes(id)
    ? expanded.value.filter((value) => value !== id)
    : [...expanded.value, id]
}
function rowState(item: ThingModelItem) {
  const index = indexFor(item),
    key = keyFor(item),
    fieldErrors = rowFieldErrors.value.get(index) || {}
  const errorMessages = Object.values(fieldErrors)
  return {
    key,
    index,
    item,
    active: active.value === key,
    focus: active.value === key ? activeFocus.value : 'name' as const,
    request: active.value === key ? editRequest.value : 0,
    dirty: isItemDirty(item),
    saving: !!props.saving,
    saveStatus: props.saveStatus || 'idle',
    existing: isExisting(item),
    visited: visited.value.has(key),
    editable: canEdit(item),
    sortable: sortable.value,
    filtering: filtering.value,
    fieldErrors,
    errorCount: errorMessages.length,
    error: errorMessages.join('；'),
  }
}
function editing(item:ThingModelItem){return {active:active.value===keyFor(item),focus:activeFocus.value,request:editRequest.value}}
function controlEditing(item:ThingModelItem,activeSurface=true){const state=editing(item);return {...state,active:state.active&&activeSurface}}
function sourceEditing(item:ThingModelItem,expanded=false,activeSurface=true){const state=controlEditing(item,activeSurface);return props.context.kind==='functions'?{...state,active:state.active&&(expanded||state.focus==='source')}:state}
function confirmRemove(item: ThingModelItem) {
  if (props.saving) return
  Modal.confirm({
    title: t('ThingModelEditor.removeConfirm', { name: item.name || item.id || t('ThingModelEditor.newItem') }),
    okText:t('Save.index.912481-0'),cancelText:t('Save.index.912481-1'),okButtonProps:{danger:true},
    onOk: () => remove(item),
  })
}
function confirmRemoveGroup(group: ModelGroup) {
  if (props.saving) return
  Modal.confirm({
    title: t('ThingModelEditor.removeGroupConfirm', { name: group.name, count: group.items.length }),
    okText:t('Save.index.912481-0'),cancelText:t('Save.index.912481-1'),okButtonProps:{danger:true},
    onOk: () => removeGroup(group),
  })
}
defineExpose({
  validate,
  accept,
  discard,
  close,
  replace: editor.replace,
  restoreItem,
  jumpToError,
  jumpNextError,
  dirty: editor.dirty,
  dirtyCount,
  validationSummary,
})
</script>
<style scoped>
.thing-model-editor {--model-details-inset:12px;container:thing-model / inline-size;min-width:0;background:var(--bg,#ffffff)}
.thing-model-editor:fullscreen { padding:24px; overflow:auto; }
.model-validation-banner {display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px 12px;margin-bottom:10px;padding:9px 12px;border:1px solid var(--error-border,#fecaca);border-radius:12px;background:var(--error-bg,#fef2f2);color:var(--error,#b91c1c);font-size:12.5px}
.model-validation-banner__main {display:flex;align-items:center;flex-wrap:wrap;gap:6px 8px;min-width:0;flex:1 1 280px}
.model-validation-banner__icon {font-size:14px;flex:none}
.model-validation-banner__title {font-weight:600;font-variant-numeric:tabular-nums}
.model-validation-banner__chips {display:inline-flex;align-items:center;flex-wrap:wrap;gap:5px}
.model-issue-chip {display:inline-flex;align-items:center;height:22px;padding:0 9px;border:1px solid var(--error-border,#fecaca);border-radius:var(--r-pill,999px);background:var(--bg,#ffffff);color:var(--error,#b91c1c);font-size:12px;font-weight:500;font-variant-numeric:tabular-nums;cursor:pointer;transition:background-color 140ms cubic-bezier(0.23,1,0.32,1),border-color 140ms cubic-bezier(0.23,1,0.32,1),color 140ms cubic-bezier(0.23,1,0.32,1)}
.model-issue-chip:hover {background:#fee2e2;border-color:#f87171}
.model-issue-chip.is-current {background:var(--error,#b91c1c);border-color:var(--error,#b91c1c);color:#ffffff}
.model-issue-chip:focus-visible,.model-validation-next:focus-visible {outline:2px solid var(--primary-color,#111113);outline-offset:2px}
.model-validation-banner__actions {display:flex;align-items:center;gap:4px;margin-inline-start:auto}
.model-validation-next {height:26px;padding:0 8px;border:0;border-radius:var(--r-pill,999px);background:transparent;color:var(--color-link,#2563eb);font-size:12px;font-weight:500;cursor:pointer;transition:background-color 140ms cubic-bezier(0.23,1,0.32,1),color 140ms cubic-bezier(0.23,1,0.32,1)}
.model-validation-next:hover {background:var(--color-link-soft,#eff6ff);color:var(--color-link-hover,#1d4ed8)}
.model-list {
  min-width: 0;
}

.model-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 22rem;
  padding: var(--space-8) var(--space-4) var(--space-10);
}

.model-no-results {
  padding: 32px 16px;
  text-align: center;
  color: var(--text-color-muted);
}

.model-group {
  min-width: 0;
}

.model-group + .model-group {
  margin-top: 8px;
}

.model-rows {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 352px), 1fr));
  align-items: stretch;
  gap: var(--space-3);
  min-height: 8px;
}
.model-row-shell {position:relative;min-width:0}
.model-row-shell > :deep(.model-item:not(.is-active)) {height:100%}
.model-row-shell.is-editing {z-index:10}
.model-row-shell:empty {height:var(--model-row-height,136px);border:1px solid var(--line,#ececec);border-radius:12px}
.model-drag-ghost {outline:2px dashed var(--color-link,#2563eb);outline-offset:-2px;border-radius:12px;background:var(--color-link-soft,#eff6ff)}
.model-drag-ghost > :deep(.model-item) {visibility:hidden}
.model-drag-moving {cursor:grabbing;box-shadow:0 12px 32px rgb(0 0 0 / 0.10),0 2px 6px rgb(0 0 0 / 0.04)}
.is-dragging-items .model-group:has(.model-drag-ghost) :deep(.ant-collapse-header) {background:var(--color-link-soft,#eff6ff)}
.model-rows.is-empty {align-items:center;min-height:36px;padding-block:0}
.is-dragging-items .model-rows.is-empty {min-height:132px;background:var(--bg-subtle,#f9f9f9);border-radius:12px}
.model-rows:has(.model-drag-ghost) > .model-drop {display:none}
.model-group-ghost {outline:2px dashed var(--color-link,#2563eb);outline-offset:2px;border-radius:12px}
.model-group-ghost > * {opacity:.22}
.model-group-chosen :deep(.ant-collapse-header) {background:var(--color-link-soft,#eff6ff)}

.model-source-control {display:flex;align-items:center;gap:8px;min-width:0}.model-source-control > :first-child {flex:1;min-width:0}
.model-drop {grid-column:1 / -1;padding:8px 12px;color:var(--text-color-muted,#8f8f8f);text-align:center;font-size:12px}
@media (prefers-reduced-motion: reduce) {
  .model-issue-chip,.model-validation-next {transition-duration:0.01ms}
}
</style>
