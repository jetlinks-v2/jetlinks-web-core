<template>
  <span
    class="status-tag"
    :class="[
      `status-tag--${status}`,
      `status-tag--${appearance}`,
      { 'status-tag--borderless': !bordered },
    ]"
  >
    <span v-if="$slots.icon" class="status-tag__icon">
      <slot name="icon" />
    </span>
    <slot>{{ text }}</slot>
  </span>
</template>

<script setup lang="ts">
import type { PropType } from 'vue'

export type StatusTagStatus = 'success' | 'warning' | 'error' | 'info' | 'processing' | 'default' | 'disabled'

defineProps({
  /** 状态颜色只表达展示语义，业务状态值应由调用方先完成映射。 */
  status: {
    type: String as PropType<StatusTagStatus>,
    default: 'default',
  },
  text: {
    type: String,
    default: undefined,
  },
  bordered: {
    type: Boolean,
    default: false,
  },
  appearance: {
    type: String as PropType<'tag' | 'text'>,
    default: 'tag',
  },
})
</script>

<style scoped lang="less">
@import '../../style/status-pill.less';

.status-tag {
  .status-pill(status-tag--);
  width: max-content;
  box-sizing: border-box;
  gap: var(--space-1);

  &.status-tag--tag:not(.status-tag--borderless) {
    border: var(--jet-theme-stroke-width) solid color-mix(in srgb, currentColor 20%, transparent);
  }
}

.status-tag__icon {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  font-size: 0.875rem;
  line-height: 1;
}

.status-tag--text {
  min-height: 22px;
  gap: var(--space-2);
  padding: 0;
  border-radius: 0;
  background: transparent;
  color: color-mix(in srgb, var(--status-tag-color) 60%, var(--jet-theme-text));
  font-size: var(--fs-14);
  font-weight: 400;

  &::before {
    content: '';
    flex: none;
    width: 12px;
    height: 12px;
    background: radial-gradient(circle, var(--status-tag-color) 2.5px, transparent 3px);
  }
}
</style>
