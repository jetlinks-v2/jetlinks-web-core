<script setup lang="ts">
import ProcessPhrase from './ProcessPhrase.vue'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useObjectPresentationRegistry } from '../../object-capability/useObjectPresentationRegistry'
import { operationRows, type Part, type UnitLabel, type Word } from './sentence'
import type { Operation } from './sequence'

const props = defineProps<{ subjectName?: string; unitLabel?: UnitLabel; step: Operation; disabled?: boolean; focus?: Word }>()
const emit = defineEmits<{ edit: [word: Word] }>()
const { t } = useI18n()
const registry = useObjectPresentationRegistry()
const rows = computed<Phrase[][]>(() => operationRows(props.step, t, registry.value, props.unitLabel, props.subjectName)
  .map((parts, index) => index ? parts : phrase(parts)))

// 连接词和紧随其后的可编辑值一起换行，保留自定义句末文本。
type Phrase = Part & { prefix?: string; suffix?: string }
function phrase(parts: Part[]): Phrase[] {
  const groups: Phrase[] = []
  let prefix = ''
  for (const part of parts) {
    if (part.edit === undefined) {
      const previous = groups.at(-1)
      const suffix = previous && !prefix && part.text.match(/^[\p{Pe}\p{Pf}\p{Po}]+/u)?.[0]
      if (suffix) previous.suffix = suffix
      prefix += part.text.slice(suffix ? suffix.length : 0)
    } else {
      groups.push({ ...part, prefix })
      prefix = ''
    }
  }
  if (prefix) groups.push({ text: prefix })
  return groups
}
</script>

<template>
  <span class="operation-content" :class="{ grouped: rows.length > 1 }">
    <span v-for="(parts, row) in rows" :key="row" :class="row ? 'member' : 'headline'">
      <template v-for="(part, i) in parts" :key="i">
        <span v-if="part.edit !== undefined && part.edit === focus && $slots.editor" class="active-word" :class="{ 'active-target': part.edit === 'target' }">
          <span v-if="part.prefix">{{ part.prefix }}</span>
          <slot name="editor" :text="part.text" />
          <span v-if="part.suffix">{{ part.suffix }}</span>
        </span>
        <ProcessPhrase v-else-if="part.edit !== undefined" :prefix="part.prefix" :suffix="part.suffix" :text="part.text" :disabled="disabled"
          :class="{ numeric: typeof part.edit === 'number' && typeof step.args[part.edit]?.value === 'number' && !step.args[part.edit].valueLabel }"
          :expanded="focus === part.edit" @edit="emit('edit', part.edit!)" />
        <span v-else>{{ part.text }}</span>
      </template>
      <slot v-if="!row" name="add" />
    </span>
  </span>
</template>

<style scoped>
.operation-content { display: block; min-width: 0; }
.headline { display: flex; flex-wrap: wrap; align-items: center; min-height: var(--step-line); }
.grouped { display: grid; grid-template-columns: fit-content(42%) minmax(0, 1fr); column-gap: 14px; }
.grouped .headline { grid-column: 1 / -1; gap: 0 4px; }
.member { display: contents; }
.member > * { min-width: 0; min-height: var(--step-line); align-items: center; align-self: center; justify-self: start; }
.member > :first-child { color: var(--jet-theme-text-secondary, var(--ant-color-text-secondary)); }
.active-word { display: inline-flex; flex-wrap: wrap; align-items: center; vertical-align: middle; column-gap: 2px; max-width: 100%; }
.active-target { flex-wrap: nowrap; }
</style>
