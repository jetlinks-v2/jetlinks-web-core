<template>
  <div class="model-definition">
    <p v-if="!detailsOnly || summary"><template v-if="!detailsOnly">{{ getTypeLabel(value?.type, t) || t('ThingModelEditor.typeUnset') }}</template><span v-if="summary">{{ detailsOnly?'':' · ' }}{{ summary }}</span></p>
    <dl v-if="value?.type==='boolean'"><dt>{{ value.trueText }}</dt><dd>{{ String(value.trueValue ?? '—') }}</dd><dt>{{ value.falseText }}</dt><dd>{{ String(value.falseValue ?? '—') }}</dd></dl>
    <dl v-else-if="value?.type==='enum'"><template v-for="(element,index) in value.elements" :key="index"><dt>{{ element.text || '—' }}</dt><dd>{{ String(element.value ?? '—') }}</dd></template></dl>
    <FieldTree v-else-if="value?.type==='object'" :value="value.properties||[]" kind="properties" readonly><template #details="{record}"><ModelDefinition v-if="!fieldObjectType(record)" :value="record.valueType" :unit-options="unitOptions" details-only /></template></FieldTree>
    <ModelDefinition v-else-if="value?.type==='array'" :value="value.elementType" :unit-options="unitOptions" />
  </div>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import FieldTree from '../components/Object/FieldTree.vue'
import { fieldObjectType } from '../components/Object/useFieldTree'
import { getTypeLabel } from '../components/Type/data'
import { modelTypeSummary } from './model'
import type { ThingModelContext } from './types'
const props = defineProps<{ value?: Record<string, any>; unitOptions?: ThingModelContext['unitOptions']; detailsOnly?:boolean }>()
const { t } = useI18n()
const summary = computed(() =>
  [...modelTypeSummary(props.value, t, props.unitOptions), props.value?.format, props.value?.bodyType]
    .filter((value) => value !== undefined && value !== '')
    .join(' · ')
)
</script>
<style scoped>
.model-definition { min-width:0; overflow-wrap:anywhere; }
.model-definition p { color:var(--text-color-secondary,#5d5d5d); font-size:12px; margin:2px 0 6px; }
.model-definition dl { display:flex; flex-wrap:wrap; gap:5px; margin:0; }
.model-definition dt { display:inline-flex; align-items:center; padding:1px 6px; border-radius:var(--r-tag,6px) 0 0 var(--r-tag,6px); background:var(--bg-subtle,#f9f9f9); border:1px solid var(--line,#ececec); border-inline-end:0; font-size:11.5px; color:var(--text-color-secondary,#5d5d5d); }
.model-definition dd { display:inline-flex; align-items:center; margin:0 4px 0 -5px; padding:1px 6px; border-radius:0 var(--r-tag,6px) var(--r-tag,6px) 0; background:var(--bg-subtle,#f9f9f9); border:1px solid var(--line,#ececec); border-inline-start:0; font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; font-size:11.5px; color:var(--text-color,#0d0d0d); }
</style>
