<template>
  <slot></slot>
</template>

<script setup lang="ts">
import type { PropType } from 'vue'
import { useLocaleProvider } from './useLocaleProvider'
defineOptions({
  name: 'JLocaleProvider'
})

const props = defineProps({
  locale: {
    type: Object as PropType<Record<string, unknown>>
  }
})
useLocaleProvider(props)
</script>
