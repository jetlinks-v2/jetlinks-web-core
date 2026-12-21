<template>
  <div :class="[hashId]">
    <transition name="j-scrollbar-fade">
      <div
        v-show="always || visible"
        ref="instance"
        :class="['j-scrollbar__bar', props.vertical ? 'is-vertical' : 'is-horizontal']"
        @mousedown="clickTrackHandler"
      >
        <div
          ref="thumb"
          class="j-scrollbar__thumb"
          :style="thumbStyle"
          @mousedown="clickThumbHandler"
        />
      </div>
    </transition>
  </div>
</template>

<script lang="ts" setup>
import { thumbProps } from './thumbProps'
import { useThumb } from './useThumb'
const props = defineProps(thumbProps)
const { instance, thumb, visible, hashId, thumbStyle, clickTrackHandler, clickThumbHandler } = useThumb(props)
</script>
