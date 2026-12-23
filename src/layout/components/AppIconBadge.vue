<template>
  <span
    class="app-icon-badge"
    :class="{ 'is-full-logo': isFullLogo }"
    :style="badgeStyle"
    aria-hidden="true"
  >
    <img
      v-if="activeSvgUrl"
      class="app-icon-badge__svg"
      :class="{ 'is-monochrome-white': isMonochromeWhite }"
      :src="getFileReadUrl(activeSvgUrl)"
      :width="svgPixelSize"
      :height="svgPixelSize"
      alt=""
      draggable="false"
      @error="svgLoadFailed = true"
    />
    <img
      v-else-if="isFullLogo"
      class="app-icon-badge__img"
      :src="getFileReadUrl(app.logoUrl)"
      :width="size"
      :height="size"
      alt=""
      draggable="false"
      @error="logoLoadFailed = true"
    />
    <AIcon
      v-else
      class="app-icon-badge__glyph"
      :type="resolvedGlyph"
      :style="{ fontSize: `${Math.round(size * 0.5)}px` }"
    />
  </span>
</template>

<script setup lang="ts">
import { getFileReadUrl } from '@jetlinks-web-core/services/file-address'
import { computed, ref, watch, type CSSProperties } from 'vue'
import { AIcon } from '@jetlinks-web/components'
import { APP_ICON_COLORS, resolveAppIconPreset } from '@jetlinks-web-core/assets/app-icons'

defineOptions({ name: 'AppIconBadge' })

export interface AppIconBadgeTarget {
  code?: string
  name?: string
  color?: string
  icon?: string
  svgUrl?: string
  logoUrl?: string
}

const props = withDefaults(defineProps<{
  app: AppIconBadgeTarget
  size?: number
  shape?: 'rounded' | 'circle'
}>(), {
  size: 40,
  shape: 'rounded',
})

const svgLoadFailed = ref(false)
const logoLoadFailed = ref(false)

const preset = computed(() => resolveAppIconPreset({
  code: props.app.code,
  name: props.app.name,
}))

const rawSvgUrl = computed(() => preset.value?.svgUrl || props.app.svgUrl || '')

watch(rawSvgUrl, () => {
  svgLoadFailed.value = false
})

watch(() => props.app.logoUrl, () => {
  logoLoadFailed.value = false
})

const activeSvgUrl = computed(() => (
  rawSvgUrl.value && !svgLoadFailed.value ? rawSvgUrl.value : ''
))

const isFullLogo = computed(() => (
  !activeSvgUrl.value && !!props.app.logoUrl && !logoLoadFailed.value
))

const isMonochromeWhite = computed(() => preset.value?.monochromeWhite === true)

const resolvedBgColor = computed(() => (
  preset.value?.color || props.app.color || APP_ICON_COLORS.blue
))

const resolvedGlyph = computed(() => (
  preset.value?.fallbackIcon || props.app.icon || 'AppstoreOutlined'
))

const resolvedScaleRatio = computed(() => preset.value?.scale ?? 0.54)

const svgPixelSize = computed(() => Math.round(props.size * resolvedScaleRatio.value))

const resolvedScalePercent = computed(() => `${Math.round(resolvedScaleRatio.value * 100)}%`)

const badgeStyle = computed<CSSProperties>(() => {
  const sizePx = `${props.size}px`
  if (isFullLogo.value) {
    return {
      '--app-icon-size': sizePx,
    } as CSSProperties
  }
  return {
    '--app-icon-size': sizePx,
    '--app-icon-radius': props.shape === 'circle' ? '50%' : `${Math.round(props.size * 0.24)}px`,
    '--app-icon-bg': resolvedBgColor.value,
    '--app-icon-glyph-scale': resolvedScalePercent.value,
  } as CSSProperties
})
</script>

<style scoped lang="less">
.app-icon-badge {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--app-icon-size, 40px);
  height: var(--app-icon-size, 40px);
  border-radius: var(--app-icon-radius, 10px);
  background-color: var(--app-icon-bg, #317ce7);
  color: #ffffff;
  overflow: hidden;
  user-select: none;
  transition: background-color 160ms cubic-bezier(0.23, 1, 0.32, 1);

  &.is-full-logo {
    overflow: visible;
    border-radius: 0;
    background-color: transparent;
  }
}

.app-icon-badge__svg {
  display: block;
  width: var(--app-icon-glyph-scale, 54%);
  height: var(--app-icon-glyph-scale, 54%);
  object-fit: contain;
  pointer-events: none;

  &.is-monochrome-white {
    filter: brightness(0) invert(1);
  }
}

.app-icon-badge__img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  background: transparent;
  pointer-events: none;
}

.app-icon-badge__glyph {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: #ffffff;
}

@media (prefers-reduced-motion: reduce) {
  .app-icon-badge {
    transition: none;
  }
}
</style>
