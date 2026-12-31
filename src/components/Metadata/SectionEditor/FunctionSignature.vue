<template>
  <code class="function-signature" :class="{'is-editing':editing.active}">
    <span class="signature-call">
    <InputEditable v-if="editing.active && editable" ref="identifier" mode="form" v-model:value="record.id" :disabled="disabled" :error="error" :max-length="64" :label="t('Base.columns.448718-14')" :title="t('ThingModelEditor.help.identifier')" :placeholder="t('Metadata.field.identifierLabel')" :text-style="{width:`${identifierWidth}ch`,maxWidth:'100%',fontFamily:'inherit','--input-editable-height':'28px'}" class="function-signature-name" @update:value="emit('clear-error')" @focusin="emit('identifier-editing',true)" @input="emit('identifier-editing',true)" @focusout="emit('identifier-editing',false)" @keydown.enter="!$event.isComposing && emit('identifier-editing',false)" />
    <button v-else-if="editable" type="button" class="signature-token function-signature-name" :title="record.id" :aria-label="t('ThingModelEditor.editFunctionId')" @click="open('id',$event)">{{ record.id || t('ThingModelEditor.idPending') }}</button>
    <span v-else class="function-signature-name" :title="record.id">{{ record.id || t('ThingModelEditor.idPending') }}</span><span class="signature-punctuation">(</span></span>
    <span v-for="(parameter,index) in inputs" :key="index" class="signature-argument"><button v-if="editable" type="button" class="signature-token" :class="{'is-selected':expanded && editing.focus===`input:${index}`}" :title="parameter?.id" :aria-label="t('ThingModelEditor.editFunctionParameter',{name:parameterName(parameter,index)})" aria-haspopup="dialog" :aria-expanded="expanded && editing.focus===`input:${index}`" @click="open(`input:${index}`,$event)">{{ parameterName(parameter,index) }}</button><span v-else :title="parameter?.id">{{ parameterName(parameter,index) }}</span><span v-if="index<inputs.length-1" class="signature-punctuation">, </span></span>
    <span class="signature-tail"><button v-if="editable" type="button" class="signature-add" :aria-label="t('Metadata.field.addParameter')" aria-haspopup="dialog" @click="open('add-input',$event)"><AIcon type="PlusOutlined" /><span v-if="!inputs.length">{{ t('ThingModelEditor.parameter') }}</span></button><span class="signature-punctuation">): </span>
    <button v-if="editable" type="button" class="signature-token signature-return" :class="{'is-selected':expanded && editing.focus==='output'}" :aria-label="t('ThingModelEditor.editFunctionReturn')" aria-haspopup="dialog" :aria-expanded="expanded && editing.focus==='output'" @click="open('output',$event)">{{ returnType }}<AIcon type="DownOutlined" class="signature-chevron" /></button><span v-else class="signature-return">{{ returnType }}</span></span>
  </code>
</template>
<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { i18nText } from '@jetlinks-web-core/components/I18n'
import InputEditable from '@jetlinks-web-core/components/Editable/InputEditable.vue'
import type { ThingModelItem, ThingModelEditingState, ThingModelFocus } from './types'
import { getTypeLabel } from '../components/Type/data'

const props=defineProps<{record:ThingModelItem;editing:ThingModelEditingState;editable:boolean;popoverOpen?:boolean;disabled?:boolean;error?:string}>()
const emit=defineEmits<{(event:'open',focus:ThingModelFocus,anchor?:HTMLElement):void;(event:'identifier-editing',value:boolean):void;(event:'clear-error'):void}>()
const {t,locale}=useI18n(),identifier=ref<{edit:()=>Promise<void>}>()
const identifierWidth=ref(12)
// Form mode updates the model on each keystroke; keep the initial slot until the card closes.
watch(()=>props.editing.active,active=>{if(active)identifierWidth.value=Math.min(32,Math.max(12,(props.record.id?.length||0)+1))},{immediate:true})
const inputs=computed<ThingModelItem[]>(()=>Array.isArray(props.record.inputs)?props.record.inputs:[])
const expanded=computed(()=>props.popoverOpen??props.editing.active)
function open(focus:ThingModelFocus,event?:MouseEvent){emit('open',focus,event?.currentTarget as HTMLElement|undefined)}
const returnType=computed(()=>props.record.output?.type?getTypeLabel(props.record.output.type,t):t('ThingModelEditor.functionNoOutput'))
const parameterName=(parameter:ThingModelItem,index:number)=>i18nText(parameter?.name,parameter?.expands?.i18nMessages?.name,locale.value)||parameter?.id||t('ThingModelEditor.signatureParameter',{index:index+1})
watch([()=>props.editing.active,()=>props.editing.focus,()=>props.editing.request],async([active,focus])=>{if(active&&focus==='id'&&props.editable){await nextTick();await identifier.value?.edit()}})
</script>
<style scoped lang="less">
.function-signature {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 2px;
  min-width: 0;
  padding: 6px 10px;
  border: 1px solid var(--line);
  border-radius: var(--r-3);
  background: var(--bg-subtle);
  font-family: var(--font-mono);
  font-size: var(--fs-13);
  line-height: 24px;
  white-space: normal;
  overflow-wrap: anywhere;
}

.signature-call {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  max-width: 100%;
  vertical-align: middle;
}

.signature-call > .function-signature-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.signature-call > .signature-punctuation {
  flex: none;
}

.signature-token {
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  padding: 1px 6px;
  border: 0;
  border-radius: var(--r-2);
  background: transparent;
  color: inherit;
  font: inherit;
  line-height: 22px;
  text-align: start;
  cursor: pointer;
  overflow-wrap: anywhere;
  transition:
    background-color var(--duration-fast) var(--ease-out),
    color var(--duration-fast) var(--ease-out);
}

.signature-token:hover,
.signature-token.is-selected {
  background: var(--color-link-soft);
  color: var(--color-link);
}

.is-editing .signature-token:not(.function-signature-name) {
  background: var(--bg);
  box-shadow: inset 0 0 0 1px var(--line-strong);
}

.is-editing .signature-token:not(.function-signature-name):hover,
.is-editing .signature-token:not(.function-signature-name).is-selected {
  background: var(--color-link-soft);
  box-shadow: inset 0 0 0 1px var(--color-link-border);
  color: var(--color-link);
}

.signature-chevron {
  margin-inline-start: 4px;
  font-size: 10px;
  color: var(--text-color-muted);
}

.signature-token:focus-visible,
.signature-add:focus-visible {
  outline: 2px solid var(--primary-color);
  outline-offset: 2px;
}

.function-signature-name {
  color: var(--text-color);
  font-weight: 600;
}

.signature-argument {
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  vertical-align: middle;
  white-space: nowrap;
}

.signature-argument > .signature-token,
.signature-argument > span:not(.signature-punctuation) {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.signature-argument > .signature-punctuation {
  flex: none;
}

.signature-tail {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  max-width: 100%;
  white-space: nowrap;
  vertical-align: middle;
}

.signature-punctuation {
  color: var(--text-color-muted);
}

.signature-return {
  color: var(--text-color);
  font-weight: 500;
}

.signature-add {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  min-width: 24px;
  height: 24px;
  padding: 0 7px;
  border: 1px dashed var(--line-strong);
  border-radius: var(--r-2);
  background: var(--bg);
  color: var(--text-color-secondary);
  vertical-align: middle;
  cursor: pointer;
  font-family: var(--font-sans);
  font-size: var(--fs-12);
  transition:
    background-color var(--duration-fast) var(--ease-out),
    border-color var(--duration-fast) var(--ease-out),
    color var(--duration-fast) var(--ease-out);
}

.signature-add:hover {
  border-color: var(--color-link-border);
  background: var(--color-link-soft);
  color: var(--color-link);
}
</style>
