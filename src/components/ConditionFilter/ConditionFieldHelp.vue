<script setup lang="ts">
import { nextTick, ref } from 'vue'
import type { ConditionFieldSchema } from './types'

const props = defineProps<{ field?: ConditionFieldSchema }>()
const open = ref(false)
const content = ref<HTMLElement>()
const trigger = ref<HTMLElement>()
const setTrigger = (element: unknown) => { trigger.value = element instanceof HTMLElement ? element : undefined }
const changeOpen = (value: boolean) => {
  if (!value && content.value?.contains(document.activeElement)) return
  open.value = value
}
const close = async () => {
  trigger.value?.focus()
  await nextTick()
  open.value = false
}
const onKeydown = (event: KeyboardEvent) => {
  if (!props.field?.help || !open.value || event.key !== 'Tab' || event.shiftKey) return false
  event.preventDefault()
  void nextTick(() => (content.value?.querySelector<HTMLElement>('a[href], button:not([disabled]), summary, [tabindex="0"]') || content.value)?.focus())
  return true
}
</script>

<template>
  <a-popover v-if="field?.help" :open="open" :trigger="['hover', 'focus']" placement="bottomLeft" :z-index="2147483647"
    :destroy-tooltip-on-hide="true" @open-change="changeOpen">
    <slot :onKeydown="onKeydown" :setTrigger="setTrigger" />
    <template #content>
      <div ref="content" class="condition-field-help" role="dialog" tabindex="-1" :aria-label="field.title"
        @click.stop @keydown.esc.stop.prevent="close" @focusin="open = true"
        @focusout="event => { if (!content?.contains(event.relatedTarget as Node)) open = false }">
        <component :is="field.help" v-if="open" :key="field.dataIndex" />
      </div>
    </template>
  </a-popover>
  <slot v-else :onKeydown="onKeydown" :setTrigger="setTrigger" />
</template>

<style scoped>
.condition-field-help { width: min(360px, calc(100vw - 48px)); max-height: min(480px, 65vh); overflow: auto; overflow-wrap: anywhere; }
</style>
