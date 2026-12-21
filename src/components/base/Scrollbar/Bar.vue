<template>
  <Thumb
    v-for="axis in axes"
    :key="axis.vertical ? 'y' : 'x'"
    v-bind="axis"
    :always="always"
  />
</template>
<script lang="ts" setup>
import Thumb from './Thumb.vue'
import { useBar } from './useBar'

const props = defineProps({
  always: {
    type: Boolean,
    default: true
  },
  minSize: {
    type: Number,
    required: true
  }
})

const { axes, handleScroll, update } = useBar(props)
defineExpose({
  handleScroll,
  update
})
</script>
