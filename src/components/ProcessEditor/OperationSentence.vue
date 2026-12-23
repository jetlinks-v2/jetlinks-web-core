<script setup lang="ts">
import ProcessPhrase from './ProcessPhrase.vue'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useObjectPresentationRegistry } from '../../object-capability/useObjectPresentationRegistry'
import { operationParts, type UnitLabel, type Word } from './sentence'
import type { Operation } from './sequence'

const props = defineProps<{ unitLabel?: UnitLabel; step: Operation; disabled?: boolean; focus?: Word }>()
const emit = defineEmits<{ edit: [word: Word] }>()
const { t } = useI18n()
const registry = useObjectPresentationRegistry()
const parts = computed(() => operationParts(props.step, t, registry.value, props.unitLabel))
</script>

<template>
  <template v-for="(part, i) in parts" :key="i">
    <ProcessPhrase v-if="part.edit !== undefined" :text="part.text" :disabled="disabled"
      :expanded="focus === part.edit" @edit="emit('edit', part.edit!)" />
    <template v-else>{{ part.text }}</template>
  </template>
</template>
