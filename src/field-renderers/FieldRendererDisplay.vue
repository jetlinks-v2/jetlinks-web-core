<script setup lang="ts">
import { ref, onErrorCaptured, watch } from 'vue'
import type { FieldDisplayProps, FieldRendererDefinition } from './types'
import { presentationValue } from '../utils/presentationValue'
const props = defineProps<FieldDisplayProps & { definition: FieldRendererDefinition }>()
const failed = ref(false)
const emit = defineEmits<{ failed: []; open: [object: import('../object-capability/types').ObjectReference] }>()
watch(() => props.definition, () => { failed.value = false })
onErrorCaptured(() => { failed.value = true; emit('failed'); return false })
</script>
<template>
  <component :is="definition.display" v-if="definition.display && !failed" :value="presentationValue(value, context.property.valueType)" :context="context" @open="!context.preview && $emit('open', $event)" />
  <slot v-else />
</template>
