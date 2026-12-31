<template>
  <button v-if="object" type="button" class="metadata-structure-link" data-field-focus="structure" :aria-label="label" :aria-description="preview || t('Metadata.field.empty')" @click="emit('configure',$event)"><code aria-hidden="true">{{ value?.type==='array'?'[{}]':'{}' }}</code><span class="metadata-structure-preview" :title="preview || t('Metadata.field.empty')">{{ preview || t('Metadata.field.empty') }}</span><span v-if="count" class="metadata-structure-count">{{ t('ThingModelEditor.objectFields',{count}) }}</span><span class="metadata-structure-action">{{ t('ThingModelEditor.edit') }}</span><AIcon type="RightOutlined" aria-hidden="true" /></button>
</template>
<script setup lang="ts">
import {computed} from 'vue'
import {useI18n} from 'vue-i18n'
import {i18nText} from '@jetlinks-web-core/components/I18n'
import {fieldObjectType} from './useFieldTree'
import type {MetadataItem} from '../../types'
const props=defineProps<{value?:MetadataItem['valueType']}>()
const emit=defineEmits<{configure:[event:MouseEvent]}>()
const {t,locale}=useI18n(),object=computed(()=>fieldObjectType({valueType:props.value}))
const count=computed(()=>object.value?.properties?.length||0)
const preview=computed(()=>{
  const fields:MetadataItem[]=object.value?.properties||[]
  const names=fields.slice(0,3).map(field=>i18nText(field.name,field.expands?.i18nMessages?.name,locale.value)||field.id||t('ThingModelEditor.newItem'))
  return [...names,...(fields.length>3?['…']:[])].join(', ')
})
const label=computed(()=>t('Metadata.field.editNamed',{name:props.value?.type==='array'?t('Metadata.editor.arrayItem',{name:t('Metadata.field.children')}):t('Metadata.field.children')}))
</script>
<style scoped lang="less">
.metadata-structure-link {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-width: 0;
  max-width: 100%;
  min-height: 34px;
  padding: 5px 10px;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-3);
  background: var(--bg-subtle);
  color: var(--text-color-secondary);
  font: inherit;
  font-size: var(--fs-12);
  line-height: 20px;
  text-align: start;
  cursor: pointer;
  transition:
    background-color var(--duration-fast) var(--ease-out),
    border-color var(--duration-fast) var(--ease-out),
    color var(--duration-fast) var(--ease-out);
}

.metadata-structure-link > code {
  flex: none;
  padding: 0 5px;
  border-radius: var(--r-1);
  background: var(--bg-control);
  font-family: var(--font-mono);
  font-size: var(--fs-12);
  color: var(--text-color-secondary);
}

.metadata-structure-preview {
  flex: 1;
  min-width: 0;
  color: var(--text-color-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.metadata-structure-count {
  flex: none;
  color: var(--text-color-secondary);
  font-variant-numeric: tabular-nums;
}

.metadata-structure-action {
  flex: none;
  font-weight: 500;
  color: var(--text-color);
}

.metadata-structure-link > .anticon {
  flex: none;
  font-size: var(--fs-12);
  color: var(--text-color-muted);
}

.metadata-structure-link:hover {
  border-color: var(--shell-control-border-hover);
  background: var(--bg);
  color: var(--text-color);
}

.metadata-structure-link:hover .metadata-structure-action,
.metadata-structure-link:hover > .anticon {
  color: var(--color-link);
}

.metadata-structure-link:focus-visible {
  outline: 2px solid var(--primary-color);
  outline-offset: 2px;
}
</style>
