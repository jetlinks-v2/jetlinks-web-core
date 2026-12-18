<template>
  <div ref="rootRef" :class="['jmp', props.className]" @click="props.onClick?.()">
    <video
      v-if="isMp4Mse"
      ref="mp4MseVideoRef"
      class="jmp__native-video"
      :muted="muted"
      :crossorigin="props.crossOriginVideo ? 'anonymous' : undefined"
      playsinline
      webkit-playsinline
      preload="auto"
      @canplay="props.onCanPlay?.()"
      @play="props.onPlay?.()"
      @pause="props.onPause?.()"
      @ended="props.onEnded?.()"
      @timeupdate="handleNativeTimeUpdate"
      @error="handleMp4MseError"
    />
    <video
      v-else-if="isRtc"
      ref="rtcVideoRef"
      class="jmp__native-video"
      :muted="muted"
      :crossorigin="props.crossOriginVideo ? 'anonymous' : undefined"
      playsinline
      webkit-playsinline
      preload="auto"
      @canplay="props.onCanPlay?.()"
      @play="props.onPlay?.()"
      @pause="props.onPause?.()"
      @ended="props.onEnded?.()"
      @timeupdate="handleNativeTimeUpdate"
      @error="handleNativeError"
    />
    <div v-else ref="playerHostRef" class="jmp__container">
      <div v-if="!props.url" class="jmp__empty">No Video</div>
    </div>
    <AiOverlayCanvas
      :root="rootRef"
      :video="resolveVideoElement()"
      :snapshot="aiOverlaySnapshot"
      :options="props.aiOverlay"
    />
  </div>
</template>

<script setup lang="ts">
import AiOverlayCanvas from './aiOverlay/AiOverlayCanvas.vue'
import { mediaPlayerProps } from './types'
import 'xgplayer/dist/index.min.css'
import { useLegacyPlayback } from './useLegacyPlayback'

defineOptions({
  name: 'LegacyPlayer',
});
const props = defineProps(mediaPlayerProps)
const {
  rootRef, playerHostRef, rtcVideoRef, mp4MseVideoRef, isMp4Mse, muted, isRtc, resolveVideoElement,
  aiOverlaySnapshot, handleMp4MseError, handleNativeTimeUpdate, handleNativeError, exposed
} = useLegacyPlayback(props)
defineExpose(exposed)
</script>

<style scoped>
.jmp,
.jmp__container,
.jmp__native-video {
  width: 100%;
  height: 100%;
}

.jmp {
  display: block;
  position: relative;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  background-color: var(--ink-1);
}

.jmp__container,
.jmp__native-video {
  display: block;
  position: absolute;
  inset: 0;
}

.jmp__native-video {
  object-fit: contain;
  background-color: var(--ink-1);
}

.jmp__empty {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--accent-ink);
  pointer-events: none;
}

.jmp__container :deep(.xgplayer),
.jmp__container :deep(.xgplayer-video-wrap),
.jmp__container :deep(.xgplayer-video),
.jmp__container :deep(video) {
  display: block;
  width: 100% !important;
  height: 100% !important;
  max-width: none !important;
  max-height: none !important;
}

.jmp__container :deep(video) {
  object-fit: contain;
}
</style>
