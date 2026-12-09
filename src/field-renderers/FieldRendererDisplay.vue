<script setup lang="ts">
import { ref, onErrorCaptured, watch } from 'vue'
import type { FieldDisplayProps, FieldRendererDefinition } from './types'
const props = defineProps<FieldDisplayProps & { definition: FieldRendererDefinition }>()
const failed = ref(false)
watch(() => props.definition, () => { failed.value = false })
onErrorCaptured(() => { failed.value = true; return false })
</script>
<template>
  <component :is="definition.display" v-if="definition.display && !failed" :value="value" :context="context" />
  <slot v-else />
</template>
