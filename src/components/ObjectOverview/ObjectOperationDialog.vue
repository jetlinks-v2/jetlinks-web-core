<script setup lang="ts">
import { computed, watch } from 'vue'
import ObjectOperationPanel from './ObjectOperationPanel.vue'
import type { ObjectContentEntry } from './ObjectContentGroup.vue'
import type { ObjectFunctionMetadata, ObjectReference } from '../../object-capability/types'
import type { DataCapabilityRuntime, OperationEvent, PersistedOperationBinding } from '../../data-capability/types'
const props = defineProps<{ entry?: ObjectContentEntry; object?: ObjectReference; runtime: () => DataCapabilityRuntime | undefined }>()
const emit = defineEmits<{ close: []; operation: [event: OperationEvent] }>()
const structured = computed(() => (props.entry?.member?.metadata as ObjectFunctionMetadata | undefined)?.inputs?.some(field => ['object', 'array'].includes(field.valueType.type)))
watch(() => {
  const member = props.entry?.member?.ref
  return member ? JSON.stringify([props.object?.type, props.object?.id, member.type, member.providerId, member.kind, member.id]) : ''
}, (value, previous) => {
  if (value && previous && value !== previous) emit('close')
})
</script>
<template>
  <a-modal :open="!!entry?.member" :title="entry?.member?.name" :width="structured ? 960 : 640" :footer="null" :body-style="{maxHeight:'70vh',overflowY:'auto'}" destroy-on-close @cancel="$emit('close')">
    <component v-if="entry?.member" :is="entry.presentation?.editor || ObjectOperationPanel" :object="object" :member="entry.member" :binding="entry.selection.binding as PersistedOperationBinding" :runtime="runtime" @close="$emit('close')" @operation="$emit('operation', $event)" />
  </a-modal>
</template>
