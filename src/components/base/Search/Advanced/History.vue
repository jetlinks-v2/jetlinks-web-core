<template>
  <div :class="['search-history-warp', hashId]">
    <FormItemRest>
      <Button
        class="search-history-button"
        type="primary"
        html-type="submit"
      >
        {{ contextLocale.advanced.history.search }}
      </Button>
    </FormItemRest>
    <Popover
      placement="bottom"
      trigger="click"
      overlay-class-name="search-history-list-pop"
      :open="historyVisible"
      @visibleChange="visibleChange"
    >
      <template #content>
        <Spin v-if="loading" />
        <Alert
          v-else-if="failed"
          type="error"
          :message="contextLocale.advanced.history.loadFailed"
        />
        <div
          v-else-if="!showEmpty"
          :class="['search-history-items', hashId]"
        >
          <div
            v-for="item in historyList"
            :key="item.id"
            class="search-history-item"
          >
            <div
              class="history-item--title"
              @click="itemClick(item.content || '')"
            >
              <Ellipsis style="width: 100%">{{ item.name }}</Ellipsis>
            </div>
            <Popconfirm
              :title="contextLocale.advanced.history.confirmDelete"
              placement="top"
              @confirm="deleteHistory(item)"
            >
              <span class="delete">
                <AIcon type="DeleteOutlined" />
              </span>
            </Popconfirm>
          </div>
        </div>
        <div
          v-else
          class="search-history-empty"
        >
          <Empty />
        </div>
      </template>
      <div
        class="search-history-button-icon"
        @click.stop="showHistoryList"
      >
        <AIcon type="DownOutlined" />
      </div>
    </Popover>
  </div>
</template>

<script setup lang="ts" name="SearchHistory">
import { computed } from 'vue'
import type { PropType } from 'vue'
import AIcon from '../../Icon'
import Empty from '../../Empty'
import Ellipsis from '../../Ellipsis'
import { Spin, Alert, Popconfirm, Button, FormItemRest, Popover } from 'ant-design-vue'
import { useLocaleReceiver } from '../../LocaleReciver'
import useSearchStyle from '../style'
import { useSearchHistory } from './useSearchHistory'

type Emit = {
  (event: 'click'): void
  (event: 'itemClick', data: string): void
}
const emit = defineEmits<Emit>()

const props = defineProps({
  target: {
    type: String,
    default: '',
    required: true
  },
  request: {
    type: Function as PropType<(target: string) => Promise<any>>,
    default: null
  },
  deleteRequest: {
    type: Function as PropType<(target: string, item: any) => Promise<any>>,
    default: null
  },
  deleteKey: {
    type: String,
    default: 'key'
  }
})

const prefixCls = computed(() => 'JSearch')
const [, hashId] = useSearchStyle(prefixCls)
const [contextLocale] = useLocaleReceiver('Search')
const {
  loading,
  failed,
  historyList,
  historyVisible,
  showEmpty,
  showHistoryList,
  visibleChange,
  itemClick,
  deleteHistory
} = useSearchHistory(props, emit)
</script>
