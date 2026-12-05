<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import InlineEditForm from '../InlineEditForm/index.vue'
import type { InlineEditFieldDefinition } from '../InlineEditForm/types'
import type { MetadataItem } from './types'
const props = defineProps<{ record: MetadataItem; kind?: string; readonly?: boolean }>()
const { t } = useI18n()
const keys = computed(() => ['semanticId', 'semanticTypes', ...(props.kind === 'model' || props.kind === 'events' ? [] : props.kind === 'functions' ? ['functionKind'] : ['semanticRole', 'valueKind', 'observedAt', 'quality'])])
const read = (key: string) => ['observedAt', 'quality'].includes(key) ? props.record.expands?.presentation?.[key] : props.record.expands?.[key]
const groups = computed(() => [{ key: 'meaning', title: t('MetadataSemantics.title'), fields: keys.value.filter(key => !props.readonly || read(key) !== undefined).map(key => ({
  key, label: t(`MetadataSemantics.${key}`), value: read(key), initialValue: read(key), readonly: props.readonly,
  editor: key === 'semanticTypes' ? 'custom' : key === 'functionKind' ? 'select' : 'text',
  displayValue: Array.isArray(read(key)) ? read(key).join(' · ') : undefined,
  options: key === 'functionKind' ? ['query', 'action'].map(value => ({ value, label: t(`MetadataSemantics.${value}`), icon: value === 'query' ? 'SearchOutlined' : 'ThunderboltOutlined' })) : undefined,
  hint: ['observedAt', 'quality'].includes(key) ? t('MetadataSemantics.samplePath') : undefined,
} as InlineEditFieldDefinition)) }].filter(group => group.fields.length))
const messages = computed(() => ({ save: t('Metadata.field.done'), cancel: t('MetadataSemantics.cancel'), empty: t('MetadataSemantics.unset'), saving: '', failed: '' }))
const classifications = computed(() => ['resource', 'record', 'observation', 'result', 'event'].map(value => ({ value, label: t(`MetadataSemantics.types.${value}`) })))
const typeValues = (value: unknown) => Array.isArray(value) ? value.map(String) : []
function change(key: string, value: unknown) {
  if (props.readonly) return
  if (typeof value === 'string') value = value.trim()
  const expands = { ...props.record.expands }
  const target = ['observedAt', 'quality'].includes(key) ? { ...expands.presentation } : expands
  if (value === undefined || value === null || value === '' || Array.isArray(value) && !value.length) delete target[key]
  else target[key] = value
  if (target !== expands) { if (Object.keys(target).length) expands.presentation = target; else delete expands.presentation }
  props.record.expands = expands
}
</script>
<template>
  <InlineEditForm v-if="groups.length" class="metadata-semantics" mode="form" :groups="groups" :messages="messages" @change="change">
    <template #editor="scope">
      <a-select v-if="scope.field.key === 'semanticTypes'" :id="scope.inputId" mode="tags" style="width:100%" :value="typeValues(scope.value)" :options="classifications" :disabled="scope.disabled" :aria-labelledby="scope.labelId" @update:value="scope.update" />
    </template>
  </InlineEditForm>
</template>
<style scoped>
.metadata-semantics { padding:var(--space-3) var(--space-4); border-top:1px solid var(--line); }
</style>
