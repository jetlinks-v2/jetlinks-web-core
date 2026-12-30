<template>
  <DefineRow v-slot="{editing}">
        <div :ref="editing?undefined:setAnchor" class="model-row" :class="{'is-active':editing&&state.active,'is-locked':!state.editable,'is-viewable':!state.editable,'has-error':(state.errorCount||0)>0}" :data-model-id="state.item.id" :data-model-key="state.key" @click="!state.editable&&toggleDetails($event)">
          <header class="model-heading">
            <AIcon v-if="context.kind!=='properties'" class="model-kind-icon" :type="context.kind==='functions'?'ThunderboltOutlined':context.kind==='events'?'BellOutlined':'TagsOutlined'" aria-hidden="true" />
            <div class="model-identity">
              <div class="model-name" :class="{'is-field-invalid':editing && expanded && !!state.fieldErrors?.name}">
                <div class="model-name-primary">
                <I18nTextEditable v-if="editing && state.visited && state.editable" v-show="expanded" mode="form" v-model:value="state.item.name" v-model:i18n-messages="state.item.expands.i18nMessages" field="name" :disabled="state.saving" :label="t('Base.columns.448718-18')" :i18n-max-length="64" :text-style="{width:'100%','--input-editable-height':'28px'}" :edit-request="expanded && state.focus==='name'?state.request:0" @update:value="emit('clearError',`${state.index}-name`)" />
                <button v-if="context.kind==='functions' && (!editing || !expanded) && state.editable" type="button" class="model-function-name" :aria-label="t('Base.columns.448718-18')" @click="emit('open','name')">{{ i18nText(state.item.name,state.item.expands.i18nMessages?.name,locale) || t('ThingModelEditor.newItem') }}</button><component :is="!state.editable?'button':'span'" v-else-if="!editing || !expanded || !state.editable" :type="!state.editable?'button':undefined" class="model-name-text" :class="{'model-view-value':!state.editable}" :aria-expanded="!state.editable?expanded:undefined" :aria-controls="!state.editable?surface?.element?.id:undefined" :title="i18nText(state.item.name,state.item.expands.i18nMessages?.name,locale)">{{ i18nText(state.item.name,state.item.expands.i18nMessages?.name,locale) || t('ThingModelEditor.newItem') }}</component>
                <span v-if="unit" class="model-unit" :title="unitLabel">{{ unit }}</span>
                </div>
                <button v-if="context.showFavorite && context.kind==='properties' && (state.editable || state.item.expands.isKeyMetric)" class="model-star" :class="{'is-starred':state.item.expands.isKeyMetric}" :disabled="!state.editable || state.saving" :aria-label="t(state.item.expands.isKeyMetric?'ThingModelEditor.unstar':'ThingModelEditor.star')" :aria-pressed="!!state.item.expands.isKeyMetric" @click.stop="emit('star')"><AIcon :type="state.item.expands.isKeyMetric?'StarFilled':'StarOutlined'" /></button>
                <a-tooltip v-if="context.isInherited?.(state.item)" :title="context.inheritedHint || t('Metadata.common.inheritedHint')"><a-tag :bordered="false" class="model-badge is-neutral">{{ context.inheritedLabel || t('Metadata.common.inherited') }}</a-tag></a-tooltip>
                <span v-if="!editing && (state.errorCount||0) > 0" class="model-badge is-error">{{ t('ThingModelEditor.pendingIssuesCount', { count: state.errorCount }) }}</span>
                <span v-else-if="!editing && state.editable && state.dirty" class="model-badge is-warning"><span class="model-badge-dot" aria-hidden="true" />{{ t('ThingModelEditor.unsavedBadge') }}</span>
              </div>
              <div v-if="editing && expanded && state.fieldErrors?.name" class="model-field-error" role="alert">{{ state.fieldErrors.name }}</div>
              <div v-if="context.kind!=='functions'" class="model-id" :class="{'is-field-invalid':editing && expanded && !!state.fieldErrors?.id}" @focusin="identifierEditing=true" @input="identifierEditing=true" @focusout="identifierEditing=false" @keydown.enter="!$event.isComposing && (identifierEditing=false)">
                <InputEditable v-if="editing && state.visited && state.editable" v-show="state.active && expanded" mode="form" v-model:value="state.item.id" :disabled="state.saving" :error="state.fieldErrors?.id" trigger="text" size="small" :text-style="{width:'100%',fontFamily:'monospace'}" :max-length="64" :placeholder="t('ThingModelEditor.idPending')" :label="t('Base.columns.448718-14')" @update:value="emit('clearError',`${state.index}-id`)" />
                <component :is="!state.editable?'button':'span'" v-if="!editing || !state.active || !state.editable" :type="!state.editable?'button':undefined" :class="{'model-view-value':!state.editable}" :aria-expanded="!state.editable?expanded:undefined" :aria-controls="!state.editable?surface?.element?.id:undefined"><code :title="state.item.id">{{ state.item.id || t('ThingModelEditor.idPending') }}</code></component>
                <a-tooltip v-if="editing && state.active && state.editable" :title="t('ThingModelEditor.help.identifier')"><button type="button" class="model-field-info" :aria-label="t('ThingModelEditor.help.identifier')"><AIcon type="InfoCircleOutlined" /></button></a-tooltip>
              </div>
              <div v-if="context.kind!=='functions' && editing && expanded && state.fieldErrors?.id" class="model-field-error" role="alert">{{ state.fieldErrors.id }}</div>
            </div>
            <div class="model-actions" @click.stop>
              <button v-if="state.sortable" class="model-drag" :class="{'row-drag':state.editable && !state.saving}" :disabled="!state.editable || state.filtering || state.saving" :aria-label="t('ThingModelEditor.drag')" @keydown="!state.filtering && !state.saving && emit('move',$event)"><AIcon type="HolderOutlined" /></button>
              <a-dropdown v-if="!context.readonly && (state.editable || context.canAdd)" :disabled="state.saving" :trigger="['click']"><a-button class="model-more shell-compact-action" type="text" size="small" :disabled="state.saving" :aria-label="t('ThingModelEditor.more')"><template #icon><AIcon type="MoreOutlined" /></template></a-button><template #overlay><a-menu><a-menu-item v-if="context.canAdd" @click="emit('copy')">{{ t('ThingModelEditor.copy') }}</a-menu-item><a-menu-item v-if="state.editable" danger @click="emit('remove')">{{ t('ThingModelEditor.remove') }}</a-menu-item></a-menu></template></a-dropdown>
              <a-tooltip :title="t(editing&&expanded?'ThingModelEditor.collapse':state.editable?'ThingModelEditor.configure':'ThingModelEditor.details')"><a-button :ref="editing?undefined:setConfigure" class="model-configure shell-compact-action" :class="{'is-open':editing&&expanded}" type="text" size="small" :disabled="state.saving" :aria-label="t(editing&&expanded?'ThingModelEditor.collapse':state.editable?'ThingModelEditor.configure':'ThingModelEditor.details')" :aria-expanded="expanded" :aria-controls="surface?.element?.id" @click="toggleDetails($event)"><template #icon><AIcon :type="editing&&expanded?'UpOutlined':state.editable?'SettingOutlined':'EyeOutlined'" /></template></a-button></a-tooltip>
            </div>
          </header>
          <div v-if="context.kind==='properties' || context.kind==='tags'" class="model-facts">
            <div class="model-type"><slot name="type" :active="editing?expanded:!expanded" /></div>
            <div v-if="context.kind!=='tags' && context.sourceOptions?.length" class="model-access"><slot name="source" :active="editing?expanded:!expanded" :expanded="editing&&expanded" /></div>
          </div>
          <template v-else-if="context.kind==='functions'">
            <div class="model-function-signature" :class="{'is-field-invalid':editing && expanded && !!state.fieldErrors?.id}">
            <FunctionSignature :record="state.item" :editing="{active:editing&&expanded,focus:state.focus,request:state.request}" :editable="state.editable" :disabled="state.saving" :error="editing&&expanded?state.fieldErrors?.id:''" :popover-open="!!navigation.current.value" @open="openFunction" @identifier-editing="identifierEditing=$event" @clear-error="emit('clearError',`${state.index}-id`)" />
            <div v-if="editing && expanded && state.fieldErrors?.id" class="model-field-error" role="alert">{{ state.fieldErrors.id }}</div>
            <div class="model-function-mode"><slot name="source" :active="editing?expanded:!expanded" :expanded="editing&&expanded" /></div>
            </div>
          </template>
          <template v-else-if="context.kind==='events'">
            <div class="model-event-heading"><div v-if="context.eventLevelOptions?.length" class="model-event-level" :class="`level-${state.item.expands.level || 'unset'}`"><slot name="source" :active="editing?expanded:!expanded" :expanded="editing&&expanded" /></div><div class="model-event-count"><slot name="type" :active="editing?expanded:!expanded" /></div></div>
            <div class="model-field-preview model-event-fields"><span v-for="(field,index) in previewFields" :key="index" :title="field.id">{{ i18nText(field.name,field.expands?.i18nMessages?.name,locale) || field.id }}</span><span v-if="fields.length>3">+{{ fields.length-3 }}</span><small v-if="!fields.length">{{ t('ThingModelEditor.eventNoFields') }}</small></div>
          </template>
          <div v-if="(!editing || !expanded) && description" class="model-description">
            <AIcon type="FileTextOutlined" aria-hidden="true" /><p :title="description">{{ description }}</p>
          </div>
        </div>
  </DefineRow>
  <article ref="card" class="model-item" :aria-label="i18nText(state.item.name,state.item.expands.i18nMessages?.name,locale) || t('ThingModelEditor.newItem')" :class="[`model-kind-${context.kind}`,{'is-active':expanded,'is-dirty':!expanded&&state.editable&&state.dirty&&!(state.errorCount||0),'has-fragment':state.active&&!expanded,'has-error':(state.errorCount||0)>0}]">
  <EditorPopover :context="i18nText(state.item.name,state.item.expands.i18nMessages?.name,locale)" @keydown="emit('keydown',$event)">
    <InlineEditSurface ref="surface" :open="expanded" :label="state.item.name || t('ThingModelEditor.configure')" :layer-class="{'is-readonly-cover':!state.editable && !extensionEditing,'is-error-cover':(state.errorCount||0)>0}" :options="{placement:'cover',anchor:()=>card,autofocus:!state.editable}">
      <template #display><RowContent :editing="false" /></template>
      <div v-if="state.visited" :class="['model-card-surface',`model-kind-${context.kind}`,{'is-saving-lock':state.saving && state.editable,'has-error':(state.errorCount||0)>0}]">
      <div class="model-lockable-body">
      <RowContent :editing="true" />
      <div class="model-panel">
        <div v-if="!state.editable" class="model-readonly-note">
          <p>{{ context.isInherited?.(state.item) ? context.inheritedHint || t('Metadata.common.inheritedHint') : t('ThingModelEditor.definitionReadonly') }}</p>
          <a-button v-if="context.isInherited?.(state.item) && context.onInheritedAction" type="link" size="small" class="model-readonly-action" @click.stop="context.onInheritedAction(state.item)">{{ context.inheritedActionLabel || t('ThingModelEditor.goToProduct') }}</a-button>
        </div>
        <slot /><slot v-if="detailsVisited" name="extension-settings" :actions-target="extensionActions" :status-target="extensionStatus" :identifier-editing="identifierEditing" :on-extension-editing="setExtensionEditing" />
        <div v-if="detailsVisited && (state.editable || description)" class="model-description model-description-editor" :class="{'is-field-invalid':!!state.fieldErrors?.description}">
          <AIcon type="FileTextOutlined" aria-hidden="true" />
          <I18nTextEditable v-if="state.editable" mode="form" v-model:value="state.item.description" v-model:i18n-messages="state.item.expands.i18nMessages" field="description" :disabled="state.saving" :label="t('Base.columns.448718-29')" textarea :text-style="{'--input-editable-height':'28px'}" :placeholder="t('ThingModelEditor.addDescription')" :i18n-max-length="200" @update:value="emit('clearError',`${state.index}-description`)" />
          <p v-else>{{ description }}</p>
          <div v-if="state.fieldErrors?.description" class="model-field-error model-description-error" role="alert">{{ state.fieldErrors.description }}</div>
        </div>
      </div>
      </div>
      <footer v-if="detailsVisited" class="model-panel-footer">
        <span v-if="footerStatus" class="model-panel-status" :class="`is-${footerStatus.tone}`">
          <AIcon v-if="footerStatus.spinning" type="LoadingOutlined" spin />
          <span>{{ footerStatus.text }}</span>
        </span>
        <div v-else ref="extensionStatus" class="model-extension-status" />
        <div class="model-panel-actions">
          <slot name="actions" />
          <div ref="extensionActions" class="model-extension-actions" />
          <a-button v-if="state.editable && state.dirty" type="text" size="small" class="shell-compact-action model-restore-action" :disabled="state.saving" @click="emit('restore')">{{ t('ThingModelEditor.restoreItem') }}</a-button>
          <a-button type="default" size="small" class="shell-compact-action model-collapse-action" :disabled="state.saving" @click="closeDetails()">{{ t('ThingModelEditor.collapse') }}</a-button>
        </div>
      </footer>
      </div>
    </InlineEditSurface>
  </EditorPopover>
  </article>
</template>
<script setup lang="ts">
import { computed, nextTick, provide, ref, watch } from 'vue'
import { createReusableTemplate } from '@vueuse/core'
import InputEditable from '@jetlinks-web-core/components/Editable/InputEditable.vue'
import { useI18n } from 'vue-i18n'
import InlineEditSurface, { useEditorDismiss } from '@jetlinks-web-core/components/InlineEditSurface'
import { I18nTextEditable, i18nText } from '@jetlinks-web-core/components/I18n'
import FunctionSignature from './FunctionSignature.vue'
import EditorPopover from '../components/EditorPopover.vue'
import {createMetadataEditorNavigation,METADATA_EDITOR_NAVIGATION} from '../components/editorNavigation'
import type { ThingModelContext, ThingModelItem, ThingModelFocus, ThingModelSaveStatus } from './types'
import {isFunctionFragmentFocus,modelUnitText} from './model'
const props = defineProps<{
  state: {
    key: string
    index: number
    item: ThingModelItem
    active: boolean
    visited: boolean
    editable: boolean
    sortable: boolean
    filtering: boolean
    error: string
    fieldErrors?: Record<string, string>
    errorCount?: number
    focus: ThingModelFocus
    request: number
    dirty: boolean
    saving?: boolean
    saveStatus?: ThingModelSaveStatus
    existing: boolean
  }
  context: ThingModelContext
}>()
const emit = defineEmits<{
  (event: 'open', field: ThingModelFocus): void
  (event: 'close' | 'star' | 'copy' | 'remove' | 'restore'): void
  (event: 'clearError', key: string): void
  (event: 'move', value: KeyboardEvent): void
  (event: 'keydown', value: KeyboardEvent): void
}>()
const { t, locale } = useI18n(),
  card = ref<HTMLElement>(),
  anchor = ref<HTMLElement>(),
  extensionActions = ref<HTMLElement>(),
  extensionStatus = ref<HTMLElement>(),
  extensionEditing = ref(false),
  viewTrigger = ref<HTMLElement>(),
  configure = ref<{$el:HTMLElement}>(),
  surface = ref<InstanceType<typeof InlineEditSurface>>()
function setExtensionEditing(value: boolean) { extensionEditing.value = value }
const [DefineRow,RowContent]=createReusableTemplate<{editing:boolean}>()
function setAnchor(value:unknown){anchor.value=value as HTMLElement|undefined}
function setConfigure(value:unknown){configure.value=value as {$el:HTMLElement}|undefined}
const returnTrigger=()=>viewTrigger.value?.isConnected?viewTrigger.value:configure.value?.$el
function openDetails(event?:MouseEvent){if(props.state.saving)return;viewTrigger.value=(event?.target as HTMLElement)?.closest?.<HTMLElement>('button')||configure.value?.$el;openFunction('details')}
function closeDetails(restoreFocus=true){if(props.state.saving)return;emit('close');if(restoreFocus)void nextTick(()=>returnTrigger()?.focus({preventScroll:true}))}
function toggleDetails(event?:MouseEvent){if(props.state.saving)return;if(expanded.value)closeDetails();else openDetails(event)}
const panel = computed(() => surface.value?.element)
const cardOpen=ref(false),identifierEditing=ref(false)
watch([()=>props.state.active,()=>props.state.focus],([active,focus])=>{
  if(!active){cardOpen.value=false;identifierEditing.value=false}
  else if(!isFunctionFragmentFocus(focus)&&focus!=='source')cardOpen.value=true
},{immediate:true})
const expanded=computed(()=>props.state.active && (props.context.kind!=='functions'||cardOpen.value))
const detailsVisited=ref(false)
watch(expanded,value=>{if(value)detailsVisited.value=true;else extensionEditing.value=false},{immediate:true})
const navigation=createMetadataEditorNavigation()
provide(METADATA_EDITOR_NAVIGATION,navigation)
function openFunction(focus:ThingModelFocus,anchor?:HTMLElement){if(navigation){if(anchor)navigation.anchor.value=anchor;if(!focus.startsWith('input:')&&!['add-input','output'].includes(focus))navigation.close(false)}emit('open',focus)}
watch([()=>props.state.active,()=>props.state.focus],([active,focus])=>{if(!active||props.context.kind==='functions'&&!isFunctionFragmentFocus(focus))navigation.close(false)})
const description = computed(() => i18nText(props.state.item.description,props.state.item.expands.i18nMessages?.description,locale.value))
const unit=computed(()=>props.context.kind==='properties'?modelUnitText(props.state.item.valueType?.unit,props.context.unitOptions,true):'')
const unitLabel=computed(()=>modelUnitText(props.state.item.valueType?.unit,props.context.unitOptions))
const fields = computed<ThingModelItem[]>(() => {
  const value = props.context.kind === 'functions' ? props.state.item.inputs : props.state.item.valueType?.properties
  return Array.isArray(value) ? value : []
})
const previewFields = computed(() => fields.value.slice(0,3))
const footerStatus = computed(() => {
  if (!props.state.editable) return undefined
  if (props.state.saving) return { tone: 'saving', spinning: true, text: t('ThingModelEditor.cardSaving') }
  if ((props.state.errorCount || 0) > 0) return { tone: 'error', spinning: false, text: t('ThingModelEditor.cardHasErrors', { count: props.state.errorCount }) }
  if (props.state.dirty) return { tone: 'dirty', spinning: false, text: t('ThingModelEditor.cardUnsavedHint') }
  if (props.state.saveStatus === 'saved') return { tone: 'saved', spinning: false, text: t('ThingModelEditor.cardSavedHint') }
  return { tone: 'idle', spinning: false, text: t('ThingModelEditor.cardUnifiedHint') }
})
useEditorDismiss({
  active: expanded,
  panel,
  anchor: () => anchor.value,
  trigger: returnTrigger,
  locked: () => !!props.state.saving,
  dismiss: closeDetails,
})
</script>
<style scoped>
.model-item {position:relative;min-width:0;font-size:var(--fs-14,14px);line-height:22px;border:1px solid var(--line,#ececec);border-radius:12px;background:var(--bg,#ffffff);transition:border-color 150ms cubic-bezier(0.23,1,0.32,1),background-color 150ms cubic-bezier(0.23,1,0.32,1)}
.model-card-surface {min-width:0;font-size:var(--fs-14,14px);font-weight:400;line-height:22px;background:var(--bg,#ffffff)}
.model-card-surface.is-saving-lock .model-lockable-body {opacity:0.6;pointer-events:none;user-select:none}
.model-item.is-active {border-color:var(--primary-color,#111113);box-shadow:0 12px 32px rgb(0 0 0 / 0.10),0 2px 6px rgb(0 0 0 / 0.04)}
.model-item.is-dirty {border-color:var(--warning-border,#fedf89);background:#fffdf8}
.model-item.has-fragment {border-color:var(--primary-color,#111113)}
.model-item:hover:not(.is-active):not(.has-error) {border-color:var(--line-strong,#e2e2e2)}
.model-item.has-error {border-color:var(--error,#b91c1c);box-shadow:0 0 0 2px rgb(185 28 28 / 0.10)}
.model-row {container:model-card / inline-size;min-width:0;padding:8px 12px}
.model-row.is-viewable {cursor:pointer}
.model-view-value {display:block;max-width:100%;min-width:0;padding:0;border:0;background:none;color:inherit;font:inherit;text-align:start;cursor:pointer}
.model-view-value:hover {color:var(--color-link,#2563eb)}
.model-view-value:focus-visible {outline:2px solid var(--primary-color,#111113);outline-offset:2px}
.model-name-primary .model-view-value {line-height:28px}
.model-heading {display:flex;align-items:flex-start;gap:8px;min-width:0}
.model-identity {flex:1;min-width:0}
.model-kind-icon {display:flex;align-items:center;justify-content:center;flex:none;width:24px;height:28px;font-size:16px;color:var(--text-color-secondary,#5d5d5d)}
.model-kind-functions .model-kind-icon {color:var(--primary-color,#111113)}
.model-name {display:flex;align-items:center;flex-wrap:wrap;gap:4px;min-height:28px;font-weight:500}
.model-name > :not(.model-star):not(.model-badge) {flex:1;min-width:0}
.model-name-primary {display:flex;align-items:center;gap:6px;min-width:0}
.model-name-primary > :not(.model-unit) {flex:0 1 auto;min-width:0;max-width:100%}
.model-name-primary > :deep(.i18n-text-editable) {flex:1;min-width:min(72px,100%)}
.model-name-primary > .model-unit {flex:0 1 auto;max-width:45%;font-size:12px;line-height:28px;font-weight:400;color:var(--text-color-muted,#8f8f8f);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.model-badge {display:inline-flex;align-items:center;gap:4px;flex:none;height:20px;margin:0;padding:0 7px;border:0;border-radius:var(--r-tag,6px);font-size:11px;font-weight:500;line-height:20px;white-space:nowrap;font-variant-numeric:tabular-nums}
.model-badge-dot {width:5px;height:5px;border-radius:50%;background:#f79009;flex:none}
.model-badge.is-neutral {background:var(--bg-control,#f2f2f2);color:var(--text-color-secondary,#5d5d5d)}
.model-badge.is-warning {border-radius:var(--r-pill,999px);background:var(--warning-bg,#fff7ed);color:var(--warning,#b54708)}
.model-badge.is-error {border-radius:var(--r-pill,999px);background:var(--error-bg,#fef2f2);color:var(--error,#b91c1c)}
.model-function-name {padding:0;border:0;background:none;color:inherit;text-align:start;font:inherit;cursor:pointer;line-height:28px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.model-function-name:hover {color:var(--color-link,#2563eb)}
.model-name-text {overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.model-id {display:flex;align-items:center;gap:6px;min-height:24px;color:var(--text-color-muted,#8f8f8f);font-size:var(--fs-12,12px)}
.model-id > :not(.model-field-info):not(.ant-tag) {flex:1;min-width:0}
.model-id code {display:block;font-size:inherit;line-height:20px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.model-field-info {flex:none;width:20px;height:24px;padding:0;border:0;background:none;color:var(--text-color-muted,#8f8f8f);cursor:help}
.model-id :deep(.ant-tag) {margin:0;font-size:11px;line-height:18px}
.is-field-invalid :deep(.inline-edit-surface) {border-radius:6px;background:var(--error-bg,#fef2f2);box-shadow:inset 0 0 0 1px var(--error,#b91c1c)}
.is-field-invalid :deep(.inline-edit-surface:focus-within) {box-shadow:inset 0 0 0 1px var(--error,#b91c1c),0 0 0 2px rgb(185 28 28 / 0.12)}
.model-field-error {margin-top:3px;font-size:12px;line-height:1.4;color:var(--error,#b91c1c);overflow-wrap:anywhere}
.model-star,.model-drag {flex:none;width:24px;height:28px;padding:0;border:0;background:none;font-size:14px;color:var(--text-color-muted,#8f8f8f);cursor:pointer}
.model-star.is-starred {color:#d89614}
.model-drag {cursor:grab;touch-action:none}
.model-drag:disabled {visibility:hidden}
.model-actions {display:flex;align-items:center;gap:2px;flex:none}
.model-actions :deep(.ant-btn) {width:26px;height:26px;flex:none;padding:0;border-radius:var(--r-pill,999px);color:var(--text-color-secondary,#5d5d5d)}
.model-actions :deep(.ant-btn:hover:not(:disabled)) {background:var(--bg-control,#f2f2f2);color:var(--text-color,#0d0d0d)}
.model-actions :deep(.anticon),.model-panel-footer :deep(.ant-btn .anticon) {font-size:14px}
.model-configure.is-open,.model-configure[aria-expanded="true"] {background:var(--bg-selected,#ebebeb);color:var(--text-color,#0d0d0d)}
.model-facts {display:flex;flex-wrap:wrap;align-items:flex-start;gap:4px 12px;min-width:0;margin-top:4px}
.model-kind-properties .model-facts {display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
.model-type {flex:1 1 200px;min-width:0}
.model-access {flex:0 1 auto;min-width:0;max-width:100%}
.model-function-flow {display:grid;grid-template-columns:64px minmax(0,1fr);align-items:start;gap:4px 12px;min-width:0;margin-top:8px}
.model-fact-caption {display:block;font-size:var(--fs-12,12px);line-height:32px;color:var(--text-color-secondary,#5d5d5d)}
.model-function-arguments {display:flex;flex-wrap:wrap;align-items:center;gap:0 4px;min-height:32px;min-width:0;padding-inline:12px;font-size:inherit}
.model-function-arguments > span {max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.model-function-arguments small,.model-function-secondary {color:var(--text-color-muted,#8f8f8f);font-size:12px}
.model-function-output {min-height:32px;padding-inline:12px;line-height:32px;overflow-wrap:anywhere}
.model-function-result {min-width:0}
.model-function-return {position:relative;min-width:0;padding-inline-start:20px}
.model-return-icon {position:absolute;inset-inline-start:6px;top:9px;font-size:14px;color:var(--text-color-muted,#8f8f8f)}
.model-function-return .model-function-output {padding-inline:12px 0}
.model-function-signature {display:block;min-width:0}
.model-function-signature > .function-signature {flex:0 1 auto;max-width:100%}
.model-function-mode {flex:0 1 auto;min-width:0;max-width:100%;color:var(--text-color-secondary,#5d5d5d);font-size:12px}
.model-function-mode :deep(.model-response-read) {padding:0;line-height:28px}
.model-function-mode :deep(.model-cell-value) {padding-block:0;padding-inline-end:0;line-height:28px}
.model-function-mode :deep(.model-value-icon) {top:7px}
.model-event-heading {display:flex;flex-wrap:wrap;align-items:flex-start;gap:12px;margin-top:8px}
.model-event-level {flex:0 1 180px;min-width:0;border-inline-start:2px solid var(--line,#ececec);padding-inline-start:8px}
.model-event-level.level-warn {border-color:var(--warning,#b54708)}
.model-event-level.level-urgent,.model-event-level.level-error,.model-event-level.level-fatal {border-color:var(--error,#b91c1c)}
.model-event-count {flex:1 1 140px;min-width:0}
.model-field-preview {display:flex;flex-wrap:wrap;gap:4px 8px;min-width:0}
.model-field-preview > span {max-width:100%;padding:1px 6px;border-radius:var(--r-1,4px);background:var(--bg-subtle,#f9f9f9);color:var(--text-color-secondary,#5d5d5d);font-size:12px;line-height:20px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.model-field-preview > small {font-size:12px;line-height:20px;color:var(--text-color-muted,#8f8f8f)}
.model-event-fields {margin-top:8px}
.model-description {display:flex;align-items:flex-start;gap:8px;min-width:0;margin-top:8px;color:var(--text-color-secondary,#5d5d5d);font-size:13px;line-height:20px}
.model-description > .anticon {flex:none;margin-top:3px;color:var(--text-color-muted,#8f8f8f)}
.model-description > :not(.anticon):not(.model-description-error) {flex:1;min-width:0}
.model-description-editor {flex-wrap:wrap;margin:0;padding:8px 12px;border-top:1px solid var(--line,#ececec)}
.model-description-error {flex:0 0 100%;padding-inline-start:22px}
.model-description p {display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;margin:0;overflow-wrap:anywhere}
.model-panel {container:thing-model / inline-size;background:inherit;color:var(--text-color,#0d0d0d);border-top:1px solid var(--line,#ececec)}
.model-readonly-note {display:flex;align-items:center;justify-content:space-between;gap:8px;margin:0;padding:7px 12px;background:var(--bg-subtle,#f9f9f9);border-bottom:1px solid var(--line,#ececec);color:var(--text-color-secondary,#5d5d5d);font-size:12px;line-height:1.45}
.model-readonly-note > p {margin:0;min-width:0;flex:1}
.model-readonly-action {flex:none;height:24px;padding:0 7px;border-radius:var(--r-pill,999px);font-size:12px;font-weight:500;color:var(--color-link,#2563eb)}
.model-readonly-action:hover {background:var(--color-link-soft,#eff6ff);color:var(--color-link-hover,#1d4ed8)}
.model-readonly-note + :deep(.metadata-settings-inline) {border-top:0}
.model-panel-footer {display:flex;flex-direction:column;gap:6px;padding:8px 12px;background:var(--bg-subtle,#f9f9f9);border-top:1px solid var(--line,#ececec);color:var(--text-color-muted,#8f8f8f);font-size:11.5px}
.model-panel-status,.model-extension-status {display:inline-flex;align-items:center;gap:5px;line-height:1.4;font-variant-numeric:tabular-nums}
.model-extension-status:empty {display:none}
.model-panel-status.is-dirty {color:var(--warning,#b54708);font-weight:500}
.model-panel-status.is-error {color:var(--error,#b91c1c);font-weight:500}
.model-panel-status.is-saving {color:var(--color-link-hover,#1d4ed8);font-weight:500}
.model-panel-status.is-saved {color:var(--success,#067647);font-weight:500}
.model-panel-actions,.model-extension-actions {display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:6px;min-width:0}
.model-extension-actions:empty {display:none}
.model-panel-actions {margin-inline-start:auto;width:100%}
.model-restore-action {color:var(--text-color-secondary,#5d5d5d)}
.model-panel-footer :deep(.ant-btn) {height:26px;padding-inline:10px;border-radius:var(--r-pill,999px);font-size:12px}
.model-panel-footer :deep(.ant-btn-icon-only) {width:26px;padding:0}
@container thing-model (max-width:400px) {.model-kind-icon {display:none}}
@media (prefers-reduced-motion: reduce) {.model-item {transition-duration:0.01ms}}
</style>
