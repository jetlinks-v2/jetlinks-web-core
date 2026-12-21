<template>
  <div
    :class="{
      'jetlinks-edit-table-wrapper': true,
      'table-full-screen': isFullscreen,
      [hashId]: true
    }"
    ref="tableWrapper"
  >
    <div class="jetlinks-edit-table-extra">
      <slot
        name="extra"
        :isFullscreen="isFullscreen"
        :fullScreenToggle="toggle"
      />
    </div>
    <div class="jetlinks-edit-table">
      <div class="jetlinks-edit-table-body">
        <VirtualTable
          ref="virtualTableRef"
          v-bind="$attrs"
          :data-source="bodyDataSource"
          :columns="newColumns"
          :scroll="scroll"
          :pagination="false"
          :virtual="{
            itemHeight: props.cellHeight,
            overscan: 5,
            threshold: props.height / props.cellHeight
          }"
        >
          <template #bodyCell="{ column, record, index }">
            <slot
              v-if="$slots[column.dataIndex]"
              :name="column.dataIndex"
              :column="column"
              :record="record"
              :index="record.__dataIndex"
              :visibleIndex="index"
            />
          </template>
          <template
            v-for="(_, slotName) in $slots"
            :key="slotName"
            #[slotName]="slotProps"
          >
            <slot
              :name="slotName"
              v-bind="slotProps || {}"
            ></slot>
          </template>
        </VirtualTable>
        <div
          class="readonly-mask"
          v-if="readonly"
        ></div>
        <slot name="bodyExtra"></slot>
      </div>
      <Group
        v-if="dataSource.length && openGroup"
        v-model:activeKey="groupActive.value"
        :options="groupOptions"
        :readonly="readonly"
        @add="addGroup"
        @delete="groupDelete"
        @edit="groupEdit"
        @change="updateGroupActive"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { editTableProps } from './tableProps'
import Group from './group.vue'
import VirtualTable from '../VirtualTable'
import { useEditTable } from './useEditTable'
defineOptions({
  name: 'JEditTable'
})

const emit = defineEmits([
  'scrollDown',
  'rightMenuClick',
  'editChange',
  'searchVisibleChange',
  'groupDelete',
  'groupEdit'
])

const props = defineProps(editTableProps)

const {
  hashId,
  tableWrapper,
  virtualTableRef,
  isFullscreen,
  toggle,
  bodyDataSource,
  newColumns,
  scroll,
  groupActive,
  groupOptions,
  addGroup,
  groupDelete,
  groupEdit,
  updateGroupActive,
  validate,
  scrollToById,
  scrollToByIndex,
  getTableWrapperRef,
  getGroupActive
} = useEditTable(props, emit)

defineExpose({
  validate,
  tableWrapper,
  scrollToById,
  scrollToByIndex,
  getTableWrapperRef,
  getGroupActive
})
</script>
