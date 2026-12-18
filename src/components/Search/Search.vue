<template>
  <div :class="classNames">
    <j-advanced-search
      :target='target'
      :type='type'
      v-bind="history"
      :columns='columns'
      :class='props.class'
      :style='myStyles'
      @search="emit('search', $event)"
      @reset="emit('reset')"
      ref="searchRef"
    />
  </div>
</template>

<script setup lang='ts'>
import type { PropType, StyleValue } from 'vue'
import type { JColumnsProps } from '../base/Search/typing'
import { useProSearch } from './useProSearch'

defineOptions({ name: 'ProSearch' })

interface Emit {
  (e: 'search', data: unknown): void
  (e: 'reset'): void
}

const props = defineProps({
  columns: {
    type: Array as PropType<JColumnsProps[]>,
    default: () => [],
    required: true
  },
  type: {
    type: String,
    default: 'advanced'
  },
  target: {
    type: String,
    default: '',
    required: true
  },
  class: {
    type: String,
    default: ''
  },
  noMargin: {
    type: Boolean,
    default: false
  },
  style: {
    type: [String, Object] as PropType<StyleValue>,
    default: () => ({
      paddingTop: '1.125rem',
      paddingBottom: '1.125rem',
    })
  }
})

const emit = defineEmits<Emit>()

const { history, searchRef, classNames, myStyles, api } = useProSearch(props)
defineExpose(api)
</script>

<style scoped>
.no-margin :deep(.JSearch-warp) {
  margin: 0;
}</style>
