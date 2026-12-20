<template>
  <div :class="['j-check-button', props.class]" :style="styles">
    <div
      v-for="item in options"
      :key="item.value"
      class="j-check-button-item"
      :class="{ selected: selected.includes(item.value), disabled: disabled || item.disabled }"
      @click="select(item)"
    >
      <slot name="label">{{ item.label }}</slot>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useGuardedChoice, type GuardedChoiceProps } from './useGuardedChoice'

defineOptions({ name: 'CheckButton' })
const props = withDefaults(defineProps<GuardedChoiceProps>(), { options: () => [], columns: 3 })
const emit = defineEmits(['update:value', 'change', 'select'])
const { selected, styles, select } = useGuardedChoice(props, emit)
</script>

<style scoped>
.j-check-button {
  display: grid;
  gap: 0.75rem 0.5rem;
  width: 100%;
}
.j-check-button .j-check-button-item {
  flex: 1;
  min-width: 0;
  padding: var(--space-2);
  border-radius: 1.25rem;
  background-color: var(--bg-hover);
  transition: all 0.3s;
  color: var(--ink-1);
  text-align: center;
  cursor: pointer;
  border: 1px solid var(--bg-hover);
}
.j-check-button .j-check-button-item:hover {
  background-color: var(--accent-soft);
  color: var(--jet-theme-primary, var(--accent));
  opacity: 0.85;
}
.j-check-button .j-check-button-item.selected {
  background-color: var(--accent-soft);
  border-color: var(--jet-theme-primary, var(--accent));
  color: var(--jet-theme-primary, var(--accent));
}
.j-check-button .j-check-button-item.disabled {
  cursor: not-allowed;
  color: color-mix(in srgb, var(--ink-1) 25%, transparent);
  background-color: var(--line-strong);
  opacity: 1;
}</style>
