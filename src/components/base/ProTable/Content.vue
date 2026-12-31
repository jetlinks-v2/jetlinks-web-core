<template>
  <div :class="['jtable-box', hashId]">
    <div v-if="skeleton" class="jtable-skeleton" aria-hidden="true">
      <div v-if="mode === 'CARD'" class="jtable-skeleton-cards" :style="{ gridTemplateColumns }">
        <div v-for="index in placeholderCount" :key="index" class="jtable-skeleton-card">
          <span class="jtable-skeleton-block jtable-skeleton-card-title" />
          <span class="jtable-skeleton-block jtable-skeleton-card-meta" />
          <span class="jtable-skeleton-block jtable-skeleton-card-detail" />
          <span class="jtable-skeleton-block jtable-skeleton-card-action" />
        </div>
      </div>
      <table v-else class="jtable-skeleton-table">
        <colgroup>
          <col v-for="(width, index) in columnWidths" :key="index" :style="{ width }" />
        </colgroup>
        <thead v-if="showHeader !== false">
          <tr class="jtable-skeleton-head">
            <th v-for="index in columnWidths.length" :key="index"><span class="jtable-skeleton-block" /></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in placeholderCount" :key="row" class="jtable-skeleton-row">
            <td v-for="index in columnWidths.length" :key="index"><span class="jtable-skeleton-block" /></td>
          </tr>
        </tbody>
      </table>
    </div>
    <template v-else-if="mode === 'CARD'">
      <div class="jtable-card">
        <div
          style="margin-bottom: 10px"
          v-if="selection && selection.type === 'checkbox'"
        >
          <a-checkbox
            :indeterminate="indeterminate"
            :checked="checkedAll"
            @change="handleCheckedAllChange"
          >
            {{ contextLocale.select.all }}
          </a-checkbox>
        </div>
        <div
          class="jtable-card-items"
          :style="{ gridTemplateColumns }"
          v-if="rows.length"
        >
          <div
            :class="['jtable-card-item', props.cardBodyClass]"
            v-for="item in rows"
            :key="rowId(item)"
            @click="onClick(item, $event)"
          >
            <slot
              name="card"
              v-bind="item"
            ></slot>
          </div>
        </div>
        <div
          class="j-table-empty"
          v-else
        >
          <slot name="emptyText">
            <EmptyRenderer />
          </slot>
        </div>
      </div>
    </template>
    <template v-else>
      <component
        :is="props.type === 'TREE' ? JVirtualTable : Table"
        v-bind="tableBindings"
        :row-selection="selection"
        :data-source="rows"
        :columns="columns"
      >
        <template
          v-for="(_, name) in forwardedSlots"
          :key="name"
          #[name]="slotProps"
        >
          <slot
            :name="name"
            v-bind="slotProps"
          />
        </template>
        <template #bodyCell="{ column, record, index }">
          <slot
            v-if="hasCellSlot(column)"
            :name="column.key || column.dataIndex"
            v-bind="record"
            :index="index"
            :column="column"
          />
          <template v-else>{{ cellText(record, column) }}</template>
        </template>
        <template #emptyText>
          <slot name="emptyText"><EmptyRenderer /></slot>
        </template>
      </component>
    </template>
  </div>
</template>

<script setup lang="ts">
import { useSlots, computed } from 'vue'
import { _contentProps } from './setting'
import { Table } from 'ant-design-vue'
import useConfigInject from 'ant-design-vue/es/config-provider/hooks/useConfigInject'
import { useTableContent } from './hooks/useTableContent'
import useProTableStyle from './style'
import { useLocaleReceiver } from '../LocaleReciver'
import JVirtualTable from '../VirtualTable'

defineOptions({
  name: 'Content'
})

const props = defineProps({
  ..._contentProps,
  column: {
    type: Number,
    default: 4
  },
  skeleton: {
    type: Boolean,
    default: false
  },
  skeletonRows: {
    type: Number,
    default: 6
  }
})
const slots = useSlots()
const { renderEmpty } = useConfigInject('table', props)
const EmptyRenderer = () => renderEmpty('Table')
const [contextLocale] = useLocaleReceiver('ProTable')
const prefixCls = computed(() => 'pro-table')
const [, hashId] = useProTableStyle(prefixCls)
const {
  rows,
  columns,
  forwardedSlots,
  tableBindings,
  selection,
  indeterminate,
  checkedAll,
  gridTemplateColumns,
  rowId,
  onClick,
  handleCheckedAllChange,
  cellText,
  hasCellSlot
} = useTableContent(props, slots)

const placeholderCount = computed(() => Number.isInteger(props.skeletonRows) && props.skeletonRows > 0 ? props.skeletonRows : 6)
const columnWidths = computed(() => {
  const widths = columns.value.map(column => column.width)
  if (!widths.length) widths.push(undefined, undefined, undefined, undefined)
  if (selection.value) widths.unshift(selection.value.columnWidth ?? 'var(--jtable-selection-width, 32px)')
  return widths.map(width => typeof width === 'number' ? width + 'px' : width)
})
</script>

<style scoped lang="less">
.jtable-skeleton {
  width: 100%;
  height: 100%;
  overflow: hidden;
}

.jtable-skeleton-block {
  display: block;
  min-width: 0;
  border-radius: var(--r-2);
  background: linear-gradient(90deg, var(--shell-control-bg), var(--bg-sunken), var(--shell-control-bg));
  background-size: 200% 100%;
  animation: jtable-skeleton-shimmer 1.5s ease-in-out infinite;
}

.jtable-skeleton-table {
  width: 100%;
  table-layout: fixed;
  border-collapse: collapse;

  th,
  td {
    padding: var(--space-3) var(--space-4);
    border-bottom: 1px solid var(--line);
  }

  th {
    height: 2.75rem;
    background: transparent;
  }

  td {
    height: 3.5rem;
  }
}

.jtable-skeleton-head .jtable-skeleton-block {
  width: 54%;
  height: 0.75rem;
  max-width: 7rem;
}

.jtable-skeleton-row .jtable-skeleton-block {
  width: 74%;
  height: 0.875rem;
}

.jtable-skeleton-row td:first-child .jtable-skeleton-block {
  width: 82%;
}

.jtable-skeleton-cards {
  display: grid;
  gap: var(--space-4);
}

.jtable-skeleton-card {
  display: flex;
  min-width: 0;
  min-height: 11rem;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-4);
  border: 1px solid var(--line);
  border-radius: var(--r-6);
  background: var(--bg);
}

.jtable-skeleton-card-title {
  width: 58%;
  height: 1rem;
  margin-bottom: var(--space-1);
}

.jtable-skeleton-card-meta {
  width: 42%;
  height: 0.75rem;
}

.jtable-skeleton-card-detail {
  width: 82%;
  height: 2rem;
  margin-top: var(--space-1);
}

.jtable-skeleton-card-action {
  width: 28%;
  height: 1.25rem;
  margin-top: auto;
}

@keyframes jtable-skeleton-shimmer {
  to {
    background-position: -200% 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .jtable-skeleton-block {
    animation: none;
  }
}
</style>
