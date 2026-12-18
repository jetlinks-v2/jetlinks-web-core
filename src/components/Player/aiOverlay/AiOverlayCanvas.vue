<template>
  <canvas v-show="normalizedOptions.enabled" ref="canvasRef" class="jmp-ai-overlay" />
</template>

<script setup lang="ts">
import { useOverlayDrawing, overlayDrawingProps } from './useOverlayDrawing'

const props = defineProps(overlayDrawingProps)
const { canvasRef, normalizedOptions } = useOverlayDrawing(props)
</script>

<style scoped>
.jmp-ai-overlay {
  position: absolute;
  inset: 0;
  z-index: 2;
  display: block;
  pointer-events: none;
}
</style>
