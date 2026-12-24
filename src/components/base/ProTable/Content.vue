<template>
  <div :class="['jtable-box', hashId]">
    <template v-if="mode === 'CARD'">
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
</script>
