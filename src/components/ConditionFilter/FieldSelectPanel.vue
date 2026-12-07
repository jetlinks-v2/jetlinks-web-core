<script setup lang="ts">
import type { PropType } from 'vue'
import { useI18n } from 'vue-i18n'
import type { SearchItem } from '../Search/Filter/typing'
import type { ConditionFilterField } from './types'
import { resolveConditionFields } from './schema'
import { ConditionMatchRank, getConditionMatchRank } from './matching'
import SelectOption from '../SelectOption/index.vue'

const typeIcons: Record<string, string> = {
  string: 'FontSizeOutlined', number: 'NumberOutlined', date: 'CalendarOutlined',
  select: 'UnorderedListOutlined', treeSelect: 'ApartmentOutlined',
}

const props = defineProps({
  fields: {
    type: Array as PropType<ConditionFilterField[]>,
    default: () => [],
  },
  activeKey: {
    type: String,
    default: undefined,
  },
  columns: {
    type: Array as PropType<SearchItem[]>,
    default: () => [],
  },
  keyword: {
    type: String,
    default: undefined,
  },
  showSearch: {
    type: Boolean,
    default: true,
  },
  loading: Boolean,
  error: Boolean,
  hasMore: Boolean,
})

const emit = defineEmits<{
  (e: 'select', value: string): void
  (e: 'hover', value: string): void
  (e: 'load-more'): void
}>()

const { t: $t } = useI18n()
const keyword = ref('')
const listRef = ref<HTMLElement>()
const resolvedFields = computed(() => resolveConditionFields(props.fields, props.columns))
const loadNearBottom = () => {
  const list = listRef.value
  if (list && list.scrollHeight - list.scrollTop - list.clientHeight <= list.clientHeight / 2
    && props.hasMore && !props.loading && !props.error) emit('load-more')
}

const filteredColumns = computed(() => {
  if (props.keyword !== undefined) {
    return resolvedFields.value
  }

  const rawKeyword = props.keyword !== undefined ? props.keyword : keyword.value
  const searchText = String(rawKeyword || '').trim().toLowerCase()

  if (!searchText) {
    return resolvedFields.value
  }

  const rank = (item: ConditionFilterField) => getConditionMatchRank(searchText,
    [item.title, item.description, item.dataIndex, ...(item.search?.matchTokens || [])])
  return resolvedFields.value.filter(item => rank(item) !== ConditionMatchRank.None)
    .sort((left, right) => rank(left) - rank(right))
})

const syncActiveIntoView = () => {
  if (!props.activeKey) {
    return
  }

  nextTick(() => {
    const activeItem = Array.from(listRef.value?.querySelectorAll<HTMLElement>('[data-field-key]') || [])
      .find(item => item.dataset.fieldKey === props.activeKey)
    activeItem?.scrollIntoView?.({
      block: 'nearest',
    })
  })
}

watch(() => props.activeKey, syncActiveIntoView)
watch(filteredColumns, (_, previous) => {
  if (!previous.length) syncActiveIntoView()
})
watch(() => props.keyword ?? keyword.value, () => {
  if (listRef.value) listRef.value.scrollTop = 0
})
</script>

<template>
  <div class="condition-field-panel">
    <div v-if="showSearch" class="condition-field-panel__title">{{ $t('components.ConditionFilter.fieldSelect.title') }}</div>
    <a-input
      v-if="showSearch"
      v-model:value="keyword"
      allow-clear
      class="condition-field-panel__search"
      :placeholder="$t('components.ConditionFilter.fieldSelect.searchPlaceholder')"
    >
      <template #prefix>
        <AIcon type="SearchOutlined" />
      </template>
    </a-input>
    <div ref="listRef" class="condition-field-panel__list" @scroll.passive="loadNearBottom">
      <button
        v-for="column in filteredColumns"
        :key="column.optionKey || column.dataIndex"
        class="condition-field-panel__item"
        :class="{ 'condition-field-panel__item--active': activeKey === (column.optionKey || column.dataIndex) }"
        :data-field-key="column.optionKey || column.dataIndex"
        :title="column.description"
        type="button"
        @mousedown.prevent
        @mouseenter="emit('hover', column.optionKey || column.dataIndex)"
        @click="emit('select', column.optionKey || column.dataIndex)"
      >
        <SelectOption class="condition-field-panel__content" :label="column.title"
          :icon="column.icon || typeIcons[column.search?.type || ''] || 'FilterOutlined'" :description="column.description">
          <template v-if="column.example && activeKey === (column.optionKey || column.dataIndex)" #description>
            <span v-if="column.description">{{ column.description }}</span>
            <span class="condition-field-panel__example">{{ column.example }}</span>
          </template>
        </SelectOption>
      </button>
      <div v-if="loading" class="condition-field-panel__empty"><a-spin size="small" /> {{ $t('components.ConditionFilter.fieldSelect.loading') }}</div>
      <button v-else-if="error || hasMore" type="button" class="condition-field-panel__more"
        @mousedown.prevent @click="emit('load-more')">
        {{ $t(error ? 'components.ConditionFilter.fieldSelect.loadFailed' : 'components.ConditionFilter.fieldSelect.loadMore') }}
      </button>
      <div v-else-if="!filteredColumns.length" class="condition-field-panel__empty">
        {{ $t('components.ConditionFilter.fieldSelect.empty') }}
      </div>
    </div>
  </div>
</template>

<style scoped>
.condition-field-panel {
  width: max-content;
  min-width: 13.75rem;
  max-width: min(28rem, calc(100vw - 2rem));
  padding: var(--space-1);
  background: var(--color-jet-bg-elevated);
  border: 1px solid var(--color-jet-border);
  border-radius: var(--radius-jet-lg);
  box-shadow: var(--jet-theme-shadow-secondary);
}
.condition-field-panel__title {
  padding: var(--space-1) var(--space-2) 0.125rem;
  color: var(--color-jet-text);
  font-size: var(--fs-12);
  font-weight: 600;
  line-height: 1.125rem;
}
.condition-field-panel__search {
  margin-bottom: 0.375rem;
}
.condition-field-panel__list {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
  max-height: 20rem;
  overflow-y: auto;
}
.condition-field-panel__item {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  width: 100%;
  padding: 0.375rem 0.5rem;
  text-align: left;
  background: transparent;
  border: 0;
  border-radius: var(--radius-jet);
  cursor: pointer;
  transition: all 0.2s ease;
}
.condition-field-panel__item:hover {
  background: var(--color-jet-border-secondary);
}
.condition-field-panel__item--active {
  background: var(--color-jet-primary-soft);
}
.condition-field-panel__item--active .condition-field-panel__content {
  color: var(--color-jet-primary);
  font-weight: 600;
}
.condition-field-panel__content {
  flex: 1;
  min-width: 0;
  max-width: 100%;
  padding: 0;
}
.condition-field-panel__example {
  display: block;
  margin-top: 0.125rem;
  color: var(--color-jet-text-secondary);
  font-size: var(--fs-12);
  line-height: 1rem;
}
.condition-field-panel__empty {
  padding: 1.25rem 0;
  color: var(--color-jet-text-disabled);
  font-size: var(--fs-12);
  text-align: center;
}
.condition-field-panel__more {
  flex-shrink: 0;
  padding: var(--space-2);
  color: var(--color-jet-primary);
  background: transparent;
  border: 0;
  cursor: pointer;
}
</style>
