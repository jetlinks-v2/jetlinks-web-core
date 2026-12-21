<template>
  <Tooltip
    placement="top"
    v-bind="typeof tooltip === 'object' ? tooltip : {}"
    :open="visible && tooltip !== false"
  >
    <template
      v-if="tooltip"
      #title
    >
      <div :class="[jEllipsisLineClampClass, jEllipsis, 'j-ellipsis-deep', hashId]">
        <slot></slot>
        <slot name="tooltip"></slot>
      </div>
    </template>
    <span
      ref="triggerRef"
      v-bind="triggerAttrs()"
      @click="handleClick"
      @mouseleave="visible = false"
      @mouseenter="handleEnter"
    >
      <slot></slot>
    </span>
  </Tooltip>
</template>

<script setup lang="ts">
import { Tooltip } from 'ant-design-vue'
import { useEllipsis } from './useEllipsis'
import { computed, mergeProps, useAttrs } from 'vue'
import useEllipsisStyle from './style'

defineOptions({
  name: 'JEllipsis'
})

const props = defineProps({
  expandTrigger: {
    type: String,
    default: undefined
  },
  /** multiline ellipsis */
  lineClamp: {
    type: [Number, String],
    default: 1
  },
  tooltip: {
    type: [Boolean, Object],
    default: true
  }
})

const prefixCls = computed(() => 'j-ellipsis')
const [, hashId] = useEllipsisStyle(prefixCls)
// define class name
const jEllipsis = 'j-ellipsis'
const jEllipsisCursorClass = 'j-ellipsis-cursor'
const jEllipsisLineClampClass = 'j-ellipsis-line-clamp'

const attrs = useAttrs()
const { expanded, triggerRef, visible, canExpand, handleEnter, handleClick } = useEllipsis(props)
const triggerAttrs = () =>
  mergeProps(attrs, {
    class: [jEllipsis, jEllipsisLineClampClass, canExpand.value && jEllipsisCursorClass, hashId.value],
    style: { '-webkit-line-clamp': expanded.value ? '' : props.lineClamp }
  })
</script>
