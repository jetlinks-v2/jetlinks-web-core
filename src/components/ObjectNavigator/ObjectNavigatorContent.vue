<script setup lang="ts">
import { computed } from 'vue'
import { Alert, Button, Skeleton } from 'ant-design-vue'
import { CheckOutlined } from '@ant-design/icons-vue'
import { useI18n } from 'vue-i18n'
import NavigationTree from '../NavigationTree'
import StreamList from '../StreamList/index.vue'
import ObjectSelectOption from '../ObjectOverview/ObjectSelectOption.vue'
import ObjectTypeIcon from '../IconValue/ObjectTypeIcon.vue'
import type { ObjectReference } from '../../object-capability/types'
import type { useObjectNavigator } from './useObjectNavigator'
const props = defineProps<{ state: ReturnType<typeof useObjectNavigator>; value?: ObjectReference; type: string }>()
const emit = defineEmits<{ select: [value: ObjectReference] }>()
const { t } = useI18n()
const itemHeight = 76
const selectedKeys = computed(() => props.value?.type === props.type ? [props.value.id] : [])
function select(id: string) { const reference = props.state.select(id); if (reference) emit('select', reference) }
</script>
<template>
  <section class="object-navigator-content" :aria-busy="state.loading.value" :style="{ '--object-navigator-row-height': `${itemHeight}px` }">
    <Alert v-if="state.resolution.value.status === 'unavailable' || state.resolution.value.status === 'error' && !state.error.value" type="warning" :message="t('ObjectNavigator.selectionUnavailable')">
      <template #action><Button size="small" @click="state.resolveSelection(true)">{{ t('ObjectNavigator.retry') }}</Button></template>
    </Alert>
    <template v-if="state.treeMode.value">
      <Skeleton v-if="state.loading.value && !state.objects.value.length" active :title="false" :paragraph="{ rows: 6 }" />
      <Alert v-else-if="state.error.value" type="error" :message="t('ObjectNavigator.failed')"><template #action><Button size="small" @click="state.refresh">{{ t('ObjectNavigator.retry') }}</Button></template></Alert>
      <NavigationTree v-else :tree-data="state.tree.value?.roots || []" :search-value="state.text.value" :get-search-text="node => state.field.value === 'id' ? String(node.key) : String(node.title)" :selected-keys="selectedKeys" @select="keys => keys.length && select(String(keys[0]))">
        <template #title="node"><span class="object-navigator-content__tree-row"><ObjectTypeIcon :type-id="type" :size="15" /><slot name="row" :row="node.object"><span>{{ node.title }}</span></slot></span></template>
      </NavigationTree>
    </template>
    <StreamList v-else :key="state.revision.value" :data="state.rows.value" :item-height="itemHeight" :loading="state.loading.value" :error="state.error.value" :has-more="state.hasMore.value" @load-more="state.loadMore" @retry="state.retry">
      <template #renderItem="row"><button type="button" class="object-navigator-content__item" :aria-pressed="value?.type === type && value.id === row.id" :title="[row.name, row.id].filter(Boolean).join('\n')" @click="select(row.id)"><slot name="row" :row="row"><ObjectSelectOption :type="type" :row="row" compact /></slot><CheckOutlined class="object-navigator-content__check" aria-hidden="true" /></button></template>
    </StreamList>
  </section>
</template>
<style scoped>
.object-navigator-content { display:flex; flex-direction:column; flex:1; min-height:0; min-width:0; overflow:hidden; gap:var(--space-2,8px); }
.object-navigator-content__item { display:flex; align-items:center; gap:8px; width:100%; min-width:0; height:calc(var(--object-navigator-row-height) - 4px); box-sizing:border-box; padding:8px; overflow:hidden; border:0; border-radius:var(--r-2,6px); background:transparent; color:var(--ink-1); font:inherit; text-align:start; cursor:pointer; }
.object-navigator-content__item > :first-child { flex:1; min-width:0; }
.object-navigator-content__item :deep(.select-option) { min-width:0; max-width:100%; }
.object-navigator-content__item :deep(.select-option__text) { min-width:0; overflow:hidden; }
.object-navigator-content__item :deep(.select-option__text > span), .object-navigator-content__item :deep(.select-option__text > small) { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.object-navigator-content__item:hover, .object-navigator-content__item[aria-pressed='true'] { background:var(--accent-soft,var(--bg-hover)); }
.object-navigator-content__item[aria-pressed='true'] { color:var(--accent); }
.object-navigator-content__item:focus-visible { outline:2px solid var(--accent); outline-offset:-2px; }
.object-navigator-content__check { flex:none; font-size:12px; visibility:hidden; }
.object-navigator-content__item[aria-pressed='true'] .object-navigator-content__check { visibility:visible; }
.object-navigator-content__tree-row { display:flex; align-items:center; gap:8px; min-width:0; }
.object-navigator-content__tree-row > :last-child { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
</style>
