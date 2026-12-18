<script setup lang="ts">
import { computed, inject } from 'vue'
import { useI18n } from 'vue-i18n'
import { objectValueRenderer } from './recursiveRenderer'
import type { ObjectValueContext, ObjectValueType } from '../../object-capability/types'
import { booleanValue, childValueContext } from '../../object-capability/valueDisplay'
import { objectOverviewMessages } from './messages'

const ObjectDataView = inject(objectValueRenderer)
const props = defineProps<{ values: readonly unknown[]; metadata?: ObjectValueType; context?: ObjectValueContext }>()
const { t } = useI18n({ useScope: 'local', messages: objectOverviewMessages })
const trueText = computed(() => props.metadata?.trueText ?? t('trueValue'))
const falseText = computed(() => props.metadata?.falseText ?? t('falseValue'))
const items = computed(() => props.values.map(value => ({ value, boolean: booleanValue(value, props.metadata) })))
const label = (item: { value: unknown; boolean?: boolean }) => item.boolean === true ? trueText.value : item.boolean === false ? falseText.value : item.value == null ? t('unknown') : String(item.value)
</script>
<template>
  <div class="object-boolean-matrix">
    <div class="object-boolean-matrix__values" role="list">
      <span v-for="(item, index) in items" :key="index" role="listitem" class="object-boolean-matrix__cell" :class="{ 'is-unmapped': item.boolean === undefined }" :title="`[${index}] ${label(item)}`" :aria-label="`[${index}] ${label(item)}`">
        <small aria-hidden="true">{{ index }}</small>
        <span v-if="item.boolean !== undefined" class="object-boolean-matrix__mark" :class="{ 'is-true': item.boolean }" aria-hidden="true" />
        <ObjectDataView v-else :value="item.value" :metadata="metadata" :context="childValueContext(context, index)" compact aria-hidden="true" />
      </span>
    </div>
    <footer class="object-boolean-matrix__footer"><span class="object-boolean-matrix__legend" aria-hidden="true"><span><i class="object-boolean-matrix__mark is-true" />{{ trueText }}</span><span><i class="object-boolean-matrix__mark" />{{ falseText }}</span></span><slot name="actions" /></footer>
  </div>
</template>
<style scoped>
.object-boolean-matrix { container-type: inline-size; display: grid; gap: 6px; min-width: 0; }
.object-boolean-matrix__values { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 3.25rem), 1fr)); gap: 6px 16px; padding: 10px 12px; border-radius: var(--ant-border-radius-sm, 4px); background: var(--ant-color-fill-quaternary, var(--bg-2)); min-width: 0; }
.object-boolean-matrix__cell { display: flex; align-items: center; gap: 8px; min-width: 0; min-height: 20px; color: var(--ant-color-text, var(--ink-1)); }
.object-boolean-matrix__cell.is-unmapped { grid-column: span 2; }
.object-boolean-matrix__cell small { min-inline-size: 2.5ch; text-align: end; color: var(--ant-color-text-secondary, var(--ink-2)); font-size: var(--ant-font-size-sm, 12px); font-variant-numeric: tabular-nums; }
.object-boolean-matrix__mark { display: inline-block; flex: none; box-sizing: border-box; width: 9px; height: 9px; border: 1px solid currentColor; border-radius: 50%; }
.object-boolean-matrix__mark.is-true { background: currentColor; }
.object-boolean-matrix__legend, .object-boolean-matrix__legend > span { display: inline-flex; align-items: center; gap: 6px; }
.object-boolean-matrix__legend { flex-wrap: wrap; gap: 6px 12px; color: var(--ant-color-text-secondary, var(--ink-2)); font-size: var(--ant-font-size-sm, 12px); }
.object-boolean-matrix__footer { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 4px 12px; min-height: 24px; }
@container (max-width: 8rem) { .object-boolean-matrix__cell.is-unmapped { grid-column: auto; } }
</style>
