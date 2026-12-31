<template>
  <div
    :class="['jtable-body-spin', { 'jtable-body-spin--flush': props.flush }, hashId]"
    :style="bodyStyle"
    :aria-busy="effectiveLoading"
    ref="container"
  >
    <div class="jtable-body">
      <Header
        :initMode="mode"
        :mode="_mode"
        :modeValue="modeValue"
        @change="onCheck"
      >
        <template #headerLeftRender>
          <slot name="headerLeftRender"></slot>
        </template>
        <template #headerRightRender>
          <slot name="headerRightRender"></slot>
        </template>
      </Header>
      <Alert
        v-if="showAlert"
        :rowSelection="rowSelection || _rowSelection"
        @close="onClose"
      >
        <slot
          name="alertRender"
          :rowSelection="rowSelection || _rowSelection"
          :onClose="onClose"
        ></slot>
      </Alert>
      <Spin
        v-bind="typeof props.loading === 'object' ? props.loading : {}"
        :spinning="effectiveLoading && !showSkeleton"
        wrapperClassName="jtable-content-spin"
      >
        <Content
          v-bind="contentProps"
          :mode="_mode"
          :dataSource="_dataSource"
          :column="column"
          :skeleton="showSkeleton"
        >
          <template
            v-for="(_, key) in slots"
            :key="key"
            v-slot:[key]="slotProps"
          >
            <template v-if="!extraSlots.includes(String(key))">
              <slot
                :name="key"
                v-bind="slotProps"
              ></slot>
            </template>
          </template>
        </Content>
      </Spin>
      <Pagination
        @change="onPageChange"
        v-if="showPagination"
        v-bind="myPagination"
        :total="page.total"
        :pageIndex="page.pageIndex"
        :pageSize="page.pageSize"
        :totalLoading="page.loading"
        :totalRequest="totalRequest"
      >
        <slot
          name="paginationRender"
          :total="page.total"
          :pageSize="page.pageSize"
          :current="page.pageIndex + 1"
          :onChange="onPageChange"
        ></slot>
      </Pagination>
    </div>
  </div>
</template>

<script setup lang="ts">
import { proTableProps } from './setting'
import { Spin } from 'ant-design-vue'
import Header from './Header.vue'
import Alert from './Alert.vue'
import Content from './Content.vue'
import Pagination from './Pagination.vue'
import { computed, useSlots } from 'vue'
import { omit } from 'lodash-es'
import { useProTable } from './hooks/useProTable'

defineOptions({ name: 'JProTable' })
const props = defineProps(proTableProps)
const contentProps = computed(() => omit(props, ['flush']))
const slots = useSlots()
const emit = defineEmits<{ (event: 'requestError', error: unknown): void }>()
const {
  container,
  hashId,
  _mode,
  _dataSource,
  _rowSelection,
  column,
  effectiveLoading,
  showSkeleton,
  showAlert,
  showPagination,
  myPagination,
  page,
  extraSlots,
  onCheck,
  onClose,
  onPageChange,
  reload
} = useProTable(props, emit)
defineExpose({ reload, dataSource: _dataSource })
</script>
