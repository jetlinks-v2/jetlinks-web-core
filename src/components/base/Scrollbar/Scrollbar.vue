<template>
  <div
    ref="scrollbarRef"
    :class="['j-scrollbar', hashId]"
  >
    <div
      ref="wrapRef"
      :class="wrapKls"
      :style="wrapStyle"
      @scroll="handleScroll"
    >
      <component
        :is="tag"
        :id="id"
        ref="resizeRef"
        :class="resizeKls"
        :role="role"
        :aria-label="ariaLabel"
        :aria-orientation="ariaOrientation"
      >
        <slot />
      </component>
    </div>
    <template v-if="!native">
      <bar
        ref="barRef"
        :always="always"
        :min-size="minSize"
      />
    </template>
  </div>
</template>
<script lang="ts" setup>
import Bar from './Bar.vue'
import { scrollbarEmits, scrollbarProps } from './scrollbarProps'
import { useScrollbar } from './useScrollbar'
defineOptions({ name: 'JScrollbar' })
const props = defineProps(scrollbarProps)
const emit = defineEmits(scrollbarEmits)
const {
  scrollbarRef,
  wrapRef,
  resizeRef,
  barRef,
  hashId,
  wrapStyle,
  wrapKls,
  resizeKls,
  handleScroll,
  update,
  scrollTo,
  setScrollTop,
  setScrollLeft
} = useScrollbar(props, emit)

defineExpose({
  /** @description scrollbar wrap ref */
  wrapRef,
  /** @description update scrollbar state manually */
  update,
  /** @description scrolls to a particular set of coordinates */
  scrollTo,
  /** @description set distance to scroll top */
  setScrollTop,
  /** @description set distance to scroll left */
  setScrollLeft,
  /** @description handle scroll event */
  handleScroll
})
</script>
