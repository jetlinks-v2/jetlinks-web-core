<script setup lang="ts">
defineProps<{ text: string; prefix?: string; suffix?: string; expanded?: boolean; readonly?: boolean; disabled?: boolean; removable?: boolean }>()
defineEmits<{ edit: []; remove: [] }>()
</script>

<template>
  <span class="process-phrase">
    <span v-if="prefix" class="phrase-prefix">{{ prefix }}</span>
    <span v-if="readonly">{{ text }}</span>
    <button v-else type="button" class="process-word" :aria-expanded="expanded" :disabled="disabled" @click="$emit('edit')">{{ text }}</button>
    <span v-if="suffix">{{ suffix }}</span>
    <button v-if="removable && !disabled" class="phrase-remove" type="button"
      :aria-label="$t('components.ProcessEditor.delete') + ' ' + text" @click="$emit('remove')">
      <AIcon type="CloseOutlined" />
    </button>
  </span>
</template>

<style scoped>
.process-phrase { display: inline-flex; align-items: baseline; max-width: 100%; vertical-align: middle; }
.phrase-prefix { flex: 0 1 auto; min-width: 0; margin-inline-end: 2px; }
.process-word {
  min-width: 0; max-width: 100%;
  display: inline; background: transparent; cursor: pointer; padding: 2px; border: none; font: inherit; line-height: 1.6; color: var(--jet-theme-primary, var(--ant-color-primary)); text-decoration: underline dotted;
  text-underline-offset: 5px; text-decoration-thickness: 1px; white-space: normal; text-wrap: balance; overflow-wrap: anywhere; text-align: start;
}
.process-phrase.numeric .process-word { padding-inline: 8px; font-variant-numeric: tabular-nums; }
.process-word:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; border-radius: 4px; }
.process-word:disabled { color: inherit; cursor: default; text-decoration: none; }
.process-word:enabled:hover, .process-word[aria-expanded=true] {
  background: var(--jet-theme-primary-soft, var(--ant-color-primary-bg)); border-radius: 4px; text-decoration-style: solid;
}
.phrase-remove { color: var(--jet-theme-text-secondary, var(--ant-color-text-secondary)); border: 0; background: none; padding: 0 4px; font-size: 12px; cursor: pointer; }
.phrase-remove:hover, .phrase-remove:focus-visible { color: var(--ant-color-error); }
@media (hover: hover) {
  .process-phrase { position: relative; }
  .phrase-remove {
    position: absolute; inset-inline-end: -9px; top: -14px; line-height: 19px;
    border-radius: 50%; background: var(--ant-color-bg-container, #fff);
  }
  .process-phrase:not(:hover):not(:focus-within) .phrase-remove { opacity: 0; pointer-events: none; }
}
</style>
