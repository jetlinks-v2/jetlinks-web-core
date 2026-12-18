<script setup lang="ts">
import { computed, inject } from 'vue'
import { useI18n } from 'vue-i18n'
import KvGrid from '../KvGrid/index.vue'
import { objectValueRenderer } from './recursiveRenderer'
import { objectOverviewMessages } from './messages'
import { childValueContext, fieldRole, isStateFields, observationFields, valueFieldName, type ObjectValueField } from '../../object-capability/valueDisplay'
import type { ObjectReference, ObjectValueContext, ObjectValueType } from '../../object-capability/types'

const ObjectDataView = inject(objectValueRenderer)
const props = defineProps<{ fields: ObjectValueField[]; value: Record<string, unknown>; metadata?: ObjectValueType; context?: ObjectValueContext }>()
defineEmits<{ open: [object: ObjectReference] }>()
const { t, locale } = useI18n({ useScope: 'local', messages: objectOverviewMessages })
const states = computed(() => isStateFields(props.fields))
const evidence = (field: ObjectValueField) => field.metadata && observationFields(field.metadata, props.value, props.metadata)
</script>
<template>
  <KvGrid class="object-value-fields" :class="{ 'object-value-fields--states': states }" :cols="2" :gap="16" :cell-layout="states ? 'inline' : 'stack'" label-width="minmax(0, 1fr)">
    <div v-for="field in fields" :key="field.id" class="kv-cell" :class="{ 'object-value-fields__result': fieldRole(field.metadata) === 'result' }">
      <dt>{{ valueFieldName(field.metadata, locale, field.id) }}</dt>
      <dd><ObjectDataView :value="field.value" :metadata="field.metadata?.valueType" :context="childValueContext(context, field.id, field.metadata)" compact @open="$emit('open', $event)" />
        <span v-if="evidence(field)?.observedAt || evidence(field)?.quality" class="object-value-fields__evidence">
          <span v-if="evidence(field)?.observedAt">{{ t('recordedAt') }}: <ObjectDataView :value="evidence(field)?.observedAt?.value" :metadata="{ ...evidence(field)?.observedAt?.metadata, type: 'date' }" compact /></span>
          <span v-if="evidence(field)?.quality">{{ t('quality') }}: <ObjectDataView :value="evidence(field)?.quality?.value" :metadata="evidence(field)?.quality?.metadata" compact /></span>
        </span>
      </dd>
    </div>
  </KvGrid>
</template>
<style scoped>
.object-value-fields { grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr)); width: 100%; }
.object-value-fields__result { --object-value-font-size: var(--ant-font-size-heading-4, 20px); }
.object-value-fields--states .kv-cell { padding: 8px 0; border-bottom: 1px solid var(--ant-color-border-secondary, var(--line)); }
.object-value-fields--states dd { text-align: end; }
.object-value-fields__evidence { --object-value-font-size: var(--ant-font-size-sm, 12px); display: flex; flex-wrap: wrap; gap: 4px 12px; margin-top: 4px; font-size: var(--ant-font-size-sm, 12px); font-weight: 400; color: var(--ant-color-text-secondary, var(--ink-2)); }
</style>
