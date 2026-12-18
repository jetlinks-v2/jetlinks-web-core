<template>
  <div
    :class="['j-title', hashId]"
    :style="style"
  >
    <div class="j-title-content">{{ data }}</div>
    <slot name="extra"></slot>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import useTitleStyle from './style'

defineOptions({
  name: 'JTitle'
})

const props = defineProps({
  data: {
    type: String,
    default: ''
  },
  style: {
    type: Object,
    default: () => ({})
  }
})

const prefixCls = computed(() => 'j-title')
const [, hashId] = useTitleStyle(prefixCls)
</script>
