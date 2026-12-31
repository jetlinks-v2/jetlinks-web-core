<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useElementSize, watchDebounced, watchOnce } from '@vueuse/core'
import { computed, ref, useId, watch } from 'vue'
import { objectOverviewMessages } from './messages'
import ObjectSelectOption from './ObjectSelectOption.vue'
import ObjectTypeIcon from '../IconValue/ObjectTypeIcon.vue'
import { directoryAncestors } from '../ObjectNavigator/directoryTree'
import { objectPresentation } from '../../object-capability/presentations'
import { useObjectPresentationRegistry } from '../../object-capability/useObjectPresentationRegistry'
import { useObjectReferenceOptions } from '../../object-capability/useObjectReferenceOptions'
import type { ObjectReference, ObjectReferenceValue, PropertyReferenceMapping } from '../../object-capability/types'
import type { ObjectUsageScope } from '../../object-capability/usages'
const props = defineProps<{
  reference: PropertyReferenceMapping
  current?: ObjectReference
  owner?: ObjectReference
  value?: string | null
  valueLabel?: string
  disabled?: boolean
  required?: boolean
  label: string
  selection?: ObjectUsageScope
  mode?: 'popup' | 'field'
  placeholder?: string
}>()
const emit = defineEmits<{ 'update:value': [value: string | null]; select: [item: ObjectReferenceValue['items'][number] | null]; confirm: []; cancel: [] }>()
const i18n = useI18n({ useScope: 'local', messages: objectOverviewMessages })
const t = i18n.t
const locale = computed(() => i18n.locale?.value || '')
const registry = useObjectPresentationRegistry()
const presentation = computed(() => objectPresentation(props.reference.targetType, registry.value))
const field = computed(() => props.mode === 'field')
const open = ref(false)
const candidates = useObjectReferenceOptions(
  () => ({
    ...props,
    directory: presentation.value?.directory,
    searchById: presentation.value?.directorySearchById,
    locale: locale.value,
  }),
  () => !field.value || open.value,
)
const treeMode = computed(() => Boolean(candidates.treeMode?.value))
const search = ref('')
const expandedKeys = ref<string[]>([])
const activeExpandedKeys = computed(() => search.value.trim() ? (candidates.filteredExpandedKeys?.value ?? []) : expandedKeys.value)
const duplicateLabels = computed(() => {
  const seen = new Set<string>(), duplicates = new Set<string>()
  for (const { label } of candidates.options.value) {
    if (seen.has(label)) duplicates.add(label)
    seen.add(label)
  }
  return duplicates
})
const emptyMessage = computed(() => {
  if (candidates.loading.value) return t('loading')
  if (candidates.error.value) return t('loadFailed')
  return t(search.value.trim() ? 'noMatches' : 'empty')
})
// 外层浮层可能在隐藏时挂载，实际有宽度后再展开，避免按零宽度初始化。
const host = ref<HTMLElement>()
const { width } = useElementSize(host)
watchOnce(() => width.value > 0, () => { if (!field.value) open.value = true })
const popupContainer = (trigger: HTMLElement) => trigger.parentElement || trigger
watch(open, visible => { if (field.value && !visible) search.value = '' })
watch(() => candidates.tree?.value, nextTree => {
  if (!nextTree) { expandedKeys.value = []; return }
  if (props.value && nextTree.index.has(props.value)) {
    expandedKeys.value = directoryAncestors(nextTree, props.value)
  } else if (nextTree.roots.length === 1) {
    expandedKeys.value = [nextTree.roots[0].key]
  } else {
    expandedKeys.value = []
  }
})
const inputId = useId()
watchDebounced(search, value => {
  if (!treeMode.value && (!field.value || open.value)) candidates.search(value)
}, { debounce: 250 })
function onTreeSearch(value: string) {
  search.value = value
  if (!field.value || open.value) candidates.search(value)
}
function onTreeExpand(keys: (string | number)[]) {
  if (!search.value.trim()) expandedKeys.value = keys.map(String)
}
function select(value: unknown) {
  if (props.disabled || (props.required && value == null)) return
  if (value == null) { emit('update:value', null); emit('select', null); emit('confirm') }
  else if (typeof value === 'string') {
    const matched = candidates.options.value.find(option => option.value === value && !option.disabled)
    if (!matched) return
    emit('update:value', value)
    emit('select', { type: props.reference.targetType, id: value, name: matched.label || matched.row.name, display: candidates.displays.value.get(value) })
    emit('confirm')
  }
}
function scroll(event: UIEvent) {
  const element = event.target as HTMLElement
  if (element.scrollTop + element.clientHeight >= element.scrollHeight - 1 && !candidates.error.value) void candidates.load()
}
</script>
<template>
  <div ref="host" class="object-reference-select">
    <label :for="inputId" class="object-reference-select__label">{{ label }}</label>
    <a-tree-select
      v-if="treeMode"
      :id="inputId"
      :value="value ?? undefined"
      :disabled="disabled"
      :allow-clear="!required"
      show-search
      show-arrow
      :search-value="search"
      :autofocus="!field"
      :placeholder="placeholder"
      :filter-tree-node="false"
      :tree-data="candidates.treeData?.value ?? []"
      :tree-expanded-keys="activeExpandedKeys"
      :tree-line="{ showLeafIcon: false }"
      tree-node-label-prop="label"
      :loading="candidates.loading.value"
      :open="open"
      :dropdown-match-select-width="!field || width >= 280"
      :dropdown-style="{ minWidth: '16rem', maxHeight: '320px', overflow: 'auto' }"
      :get-popup-container="field ? undefined : popupContainer"
      @dropdown-visible-change="open = $event"
      @tree-expand="onTreeExpand"
      @search="onTreeSearch"
      @change="select"
    >
      <template #title="node">
        <span class="object-reference-select__tree-node" :title="node.label">
          <ObjectTypeIcon :type-id="reference.targetType" :size="14" />
          <span class="object-reference-select__tree-label">{{ node.label }}</span>
        </span>
      </template>
      <template #notFoundContent>
        <span class="object-reference-select__empty">
          <span>{{ emptyMessage }}</span>
          <a-button v-if="candidates.error.value" type="link" size="small" @mousedown.prevent @click="candidates.load(true)">{{ t('retry') }}</a-button>
        </span>
      </template>
    </a-tree-select>
    <a-select
      v-else
      :id="inputId" :value="value ?? undefined" :disabled="disabled" :allow-clear="!required"
      show-search :autofocus="!field" :placeholder="placeholder" :filter-option="false"
      :options="candidates.options.value" :loading="candidates.loading.value" option-label-prop="label"
      :open="open" :get-popup-container="field ? undefined : popupContainer"
      @dropdown-visible-change="open = $event" @search="search = $event" @change="select" @popup-scroll="scroll"
    >
      <template #option="option">
        <ObjectSelectOption :type="reference.targetType" :row="option.row" :display="candidates.displays.value.get(option.value)"
          :hide-identifier="field && !duplicateLabels.has(option.label)" :compact="field" />
      </template>
      <template #notFoundContent><span>{{ emptyMessage }}</span></template>
      <template v-if="field" #dropdownRender="{ menuNode }">
        <component :is="menuNode" />
        <div v-if="candidates.error.value || candidates.hasMore.value" @mousedown.prevent>
          <a-button block type="link" size="small" :loading="candidates.loading.value" @click="candidates.load()">
            {{ t(candidates.error.value ? 'retry' : 'showMore') }}
          </a-button>
        </div>
      </template>
    </a-select>
    <a-button v-if="!field && candidates.error.value" type="link" size="small" @click="candidates.load(treeMode)">{{ t('retry') }}</a-button>
    <a-button v-if="!field && candidates.hasMore.value" type="link" size="small" :loading="candidates.loading.value" @click="candidates.load()">{{ t('showMore') }}</a-button>
    <a-button v-if="!field" type="text" size="small" @click="emit('cancel')">{{ t('cancel') }}</a-button>
  </div>
</template>
<style scoped>
.object-reference-select { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; min-width: 0; }
.object-reference-select__label { position: absolute; width: 1px; height: 1px; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.object-reference-select :deep(.ant-select) { flex: 1; min-width: min(220px, 100%); }
.object-reference-select__tree-node { display: inline-flex; align-items: center; gap: 6px; min-width: 0; max-width: 100%; }
.object-reference-select__tree-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.object-reference-select__empty { display: inline-flex; align-items: center; gap: 4px; }
</style>
