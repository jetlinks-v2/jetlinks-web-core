<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import InlineEditForm from '../InlineEditForm/index.vue'
import type { InlineEditFieldDefinition } from '../InlineEditForm/types'
import type { MetadataItem } from './types'
import { semanticFieldPaths } from './semanticValidation'
const props = defineProps<{ record: MetadataItem; kind?: string; readonly?: boolean; compact?: boolean }>()
const { t } = useI18n()
const pathKeys: Partial<Record<string, readonly [string, string]>> = semanticFieldPaths
const keys = computed(() => ['semanticId', 'semanticTypes', ...(props.kind === 'model' || props.kind === 'events' ? [] : props.kind === 'functions' ? ['functionKind'] : ['semanticRole', 'valueKind', 'observedAt', 'quality']), ...(props.record.expands?.participation ? ['contextProperty'] : []), ...(props.record.expands?.validity ? ['validFrom','validTo'] : []), ...(props.record.expands?.reference?.labelProperty ? ['labelProperty'] : [])])
const read = (key: string) => pathKeys[key] ? props.record.expands?.[pathKeys[key][0]]?.[pathKeys[key][1]] : props.record.expands?.[key]
const classifications = computed(() => ['resource', 'record', 'observation', 'result', 'event'].map(value => ({ value, label: t(`MetadataSemantics.types.${value}`) })))
const functionKinds = computed(() => ['query', 'action'].map(value => ({ value, label: t(`MetadataSemantics.${value}`), icon: value === 'query' ? 'SearchOutlined' : 'ThunderboltOutlined' })))
const valueKinds = ['observed', 'calculated', 'forecast', 'nominal', 'setpoint']
function displayValue(key: string) {
  const value = read(key)
  if (key === 'semanticTypes' && Array.isArray(value)) return value.map(value => classifications.value.find(item => item.value === value)?.label || value).join(' · ')
  if (key === 'functionKind') return functionKinds.value.find(item => item.value === value)?.label || value
  if (key === 'valueKind' && valueKinds.includes(value)) return t(`MetadataSemantics.valueKinds.${value}`)
  return undefined
}
const groups = computed(() => [{ key: 'meaning', title: t('MetadataSemantics.title'), fields: keys.value.filter(key => !props.readonly || read(key) !== undefined).map(key => ({
  key, label: t(`MetadataSemantics.${key}`), value: read(key), initialValue: read(key), readonly: props.readonly,
  editor: key === 'semanticTypes' ? 'custom' : key === 'functionKind' ? 'select' : 'text',
  displayValue: displayValue(key),
  options: key === 'functionKind' ? functionKinds.value : undefined,
  hint: pathKeys[key] ? t('MetadataSemantics.samplePath') : undefined,
} as InlineEditFieldDefinition)) }].filter(group => group.fields.length))
const messages = computed(() => ({ save: t('Metadata.field.done'), cancel: t('MetadataSemantics.cancel'), empty: t('MetadataSemantics.unset'), saving: '', failed: '' }))
const summary = computed(() => groups.value.flatMap(group => group.fields).map(field => field.displayValue ?? field.value).filter(value => value !== undefined && value !== null && value !== '').join(' · '))
const typeValues = (value: unknown) => Array.isArray(value) ? value.map(String) : []
function change(key: string, value: unknown) {
  if (props.readonly) return
  if (typeof value === 'string') value = value.trim()
  const expands = { ...props.record.expands }
  const group = pathKeys[key]?.[0], field = pathKeys[key]?.[1] || key
  const target = group ? { ...expands[group] } : expands
  if (value === undefined || value === null || value === '' || Array.isArray(value) && !value.length) delete target[field]
  else target[field] = value
  if (group) { if (Object.keys(target).length) expands[group] = target; else delete expands[group] }
  props.record.expands = expands
}
function removeValidity() { if (!props.readonly) { const expands={...props.record.expands};delete expands.validity;props.record.expands=expands } }
</script>
<template>
  <component :is="readonly && compact ? 'details' : 'div'" v-if="groups.length" :class="{ 'metadata-semantics-summary': readonly && compact }">
  <summary v-if="readonly && compact"><span>{{ t('MetadataSemantics.title') }}</span><span class="metadata-semantics-summary__value">{{ summary }}</span></summary>
  <InlineEditForm class="metadata-semantics" mode="form" :groups="groups" :messages="messages" @change="change">
    <template #editor="scope">
      <a-select v-if="scope.field.key === 'semanticTypes'" :id="scope.inputId" mode="tags" style="width:100%" :value="typeValues(scope.value)" :options="classifications" :disabled="scope.disabled" :aria-labelledby="scope.labelId" @update:value="scope.update" />
    </template>
  </InlineEditForm>
  <a-button v-if="!readonly && record.expands?.validity" type="text" @click="removeValidity">{{ t('MetadataSemantics.removeValidity') }}</a-button>
  </component>
</template>
<style scoped>
.metadata-semantics { padding:var(--space-3) var(--space-4); border-top:1px solid var(--line); }
.metadata-semantics-summary { min-width:0; margin-bottom:var(--space-3); font-size:var(--fs-12); }
.metadata-semantics-summary > summary { cursor:pointer; color:var(--ink-2); padding-block:var(--space-1); overflow-wrap:anywhere; }
.metadata-semantics-summary > summary:focus-visible { outline:2px solid var(--jet-theme-primary); outline-offset:2px; }
.metadata-semantics-summary__value { margin-inline-start:var(--space-3); color:var(--ink-1); }
</style>
