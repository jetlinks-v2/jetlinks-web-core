<template>
  <div
    class="viewport"
    ref="viewport"
    @scroll="handleScroll"
  >
    <!-- 占位容器，高度为所有项总高度 -->
    <div
      class="phantom"
      :style="{ height: totalHeight + Math.max(0, endPadding) + 'px' }"
    ></div>
    <!-- 实际渲染的可见项 -->
    <div
      class="list"
      :style="{ transform: `translateY(${offset}px)` }"
    >
      <div
        v-for="item in visibleData"
        :key="keyOf(item)"
        class="list-item"
        :style="{ height: itemHeight + (isExpanded(item) ? expandedHeight : 0) + 'px' }"
      >
        <slot
          name="renderItem"
          v-bind="item"
        ></slot>
        <div
          v-if="isExpanded(item)"
          :ref="setExpansionElement"
          class="list-expansion"
        >
          <slot
            name="expandedItem"
            v-bind="item"
          ></slot>
        </div>
      </div>
    </div>
    <div v-if="$slots.footer" class="list-footer" :style="{ top: totalHeight + Math.max(0, endPadding) + 'px' }">
      <slot name="footer"></slot>
    </div>
  </div>
</template>

<script setup lang="ts" generic="T extends object">
import { useVirtualRows } from './useVirtualRows'

const props = withDefaults(defineProps<{
  data: T[]
  itemHeight?: number
  endPadding?: number
  expandedKey?: string | number
}>(), { itemHeight: 50, endPadding: 0 })
const emit = defineEmits<{
  reachBottom: []
  horizontalScroll: [left: number]
  rangeChange: [range: { start: number; end: number }]
}>()
const { viewport, handleScroll, totalHeight, offset, visibleData, keyOf, isExpanded,
  expandedHeight, setExpansionElement, exposed } = useVirtualRows(props, emit)
defineExpose(exposed)
</script>

<style scoped>
.viewport {
  width: 100%;
  position: relative;
  overflow-y: auto;
  overscroll-behavior: contain;
  &:not(:last-child) {
    border-bottom: 1px solid var(--bg-hover);
  }
}
.phantom {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
}
.list {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
}
.list-item {
  box-sizing: border-box;
  width: 100%;
}
.list-footer {
  position: absolute;
  left: 0;
  width: 100%;
}
</style>
