<template>
  <pro-search
      :columns="columns"
      :target="target"
      @search="handleSearch"
  />
  <full-page>
    <j-pro-table
        ref="tableRef"
        :columns="columns"
        :request="request"
        :defaultParams="defaultParams"
        :params="params"
        :modeValue="modeValue"
        :mode="mode"
        :gridColumns="gridColumns"
    >
      <template v-for="(_, key) in forwarded" :key="key" #[key]="slotProps">
        <slot :name="key" v-bind="slotProps"></slot>
      </template>
      <template #headerLeftRender>
        <j-permission-button
            type="primary"
            @click="handleAdd({})"
            v-if="showAdd"
            :hasPermission="`${permission}:add`"
        >
          <template #icon>
            <AIcon type="PlusOutlined"/>
          </template>
          {{ $t('CrudTable.index.150716-1') }}
        </j-permission-button>
        <slot name="headerLeftRender"></slot>
      </template>
      <template #card="slotProps">
        <slot name="card" v-bind="slotProps">
          <CardBox
              :value="slotProps"
              @click="handleView"
              :status="handleFuncValue(status, slotProps)"
              :statusText="handleFuncValue(statusText, slotProps)"
              :statusNames="statusNames"
              :imgUrl="handleFuncValue(imgUrl, slotProps)"
              :contentList="contentList?.(slotProps)"
              :actions="rowActions.filter(i => i.key !== 'view')"
              :active="selectedRowKeys?.includes?.(typeof props.rowKey === 'function' ? props.rowKey(slotProps) : slotProps[props.rowKey])"
          />
        </slot>
      </template>
      <template #actions="slotProps">
        <a-space>
          <template
              v-for="i in rowActions.filter((item) => handleFuncValue(item.show === undefined ? true : item.show, slotProps))"
              :key="i.key"
          >
            <j-permission-button
                :disabled="handleFuncValue(i.disabled, slotProps)"
                :popConfirm="i.popConfirm ? {
                  title: handleFuncValue(i.popConfirm.title, slotProps),
                  onConfirm: (e: MouseEvent) => {
                    i.popConfirm?.onConfirm?.(slotProps, e)
                  }
                }: null"
                :tooltip="i.tooltip ? {
                  title: handleFuncValue(i.tooltip.title, slotProps)
                } : null"
                @click="(e: MouseEvent) => i.onClick?.(slotProps, e)"
                type="link"
                style="padding: 0 0.3125rem"
                :danger="i.key === 'delete'"
                :hasPermission="i.hasPermission"
            >
              <template #icon>
                <AIcon :type="actionIcon(i.icon, slotProps)"/>
              </template>
            </j-permission-button>
          </template>
        </a-space>
      </template>
    </j-pro-table>
  </full-page>
  <EditDialog
      v-if="current.visible"
      :data="current.data"
      @save="onSave"
      @close="current.visible = false"
      :title="current.data.id ? `${$t('CrudTable.index.150716-1')}` : `${$t('CrudTable.index.150716-2')}`"
      :schema="schema"
      :request="updateRequest"
      :handleRequestData="handleRequestData"
  />
</template>

<script setup lang="ts">
import { actionIcon, handleFuncValue } from '../../utils/action-value'
import { crudTableProps, type CrudRow } from './utils'
import { useCrudTable } from './useCrudTable'

const props = defineProps(crudTableProps)
const emit = defineEmits<{ itemClick: [row: CrudRow] }>()
const { params, tableRef, current, forwarded, actions: rowActions, handleSearch,
  handleView, handleAdd, onSave, selectedRowKeys, exposed } = useCrudTable(props, emit)
defineExpose(exposed)
</script>
