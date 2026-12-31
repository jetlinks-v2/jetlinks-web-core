<template>
  <DefineRow v-slot="{editing}">
        <div :ref="editing?undefined:setAnchor" class="model-row" :class="{'is-active':editing&&state.active,'is-locked':!state.editable,'is-viewable':!state.editable,'has-error':(state.errorCount||0)>0}" :data-model-id="state.item.id" :data-model-key="state.key" @click="!state.editable&&toggleDetails($event)">
          <header class="model-heading">
            <AIcon v-if="context.kind!=='properties'" class="model-kind-icon" :type="context.kind==='functions'?'ThunderboltOutlined':context.kind==='events'?'BellOutlined':'TagsOutlined'" aria-hidden="true" />
            <div class="model-identity">
              <div class="model-name" :class="{'is-field-invalid':editing && expanded && !!state.fieldErrors?.name}">
                <div class="model-name-primary">
                <I18nTextEditable v-if="editing && state.visited && state.editable" v-show="expanded" mode="form" v-model:value="state.item.name" v-model:i18n-messages="state.item.expands.i18nMessages" field="name" :disabled="state.saving" :label="t('Base.columns.448718-18')" :i18n-max-length="64" :text-style="{width:'100%','--input-editable-height':'32px'}" :edit-request="expanded && state.focus==='name'?state.request:0" @update:value="emit('clearError',`${state.index}-name`)" />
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
                <InputEditable v-if="editing && state.visited && state.editable" v-show="state.active && expanded" mode="form" v-model:value="state.item.id" :disabled="state.saving" :error="state.fieldErrors?.id" trigger="text" size="small" :text-style="{width:'100%',fontFamily:'var(--font-mono)','--input-editable-height':'28px'}" :max-length="64" :placeholder="t('ThingModelEditor.idPending')" :label="t('Base.columns.448718-14')" @update:value="emit('clearError',`${state.index}-id`)" />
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
          <I18nTextEditable v-if="state.editable" mode="form" v-model:value="state.item.description" v-model:i18n-messages="state.item.expands.i18nMessages" field="description" :disabled="state.saving" :label="t('Base.columns.448718-29')" textarea :text-style="{'--input-editable-height':'32px'}" :placeholder="t('ThingModelEditor.addDescription')" :i18n-max-length="200" @update:value="emit('clearError',`${state.index}-description`)" />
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
<style scoped lang="less" src="./ThingModelRow.less" />
