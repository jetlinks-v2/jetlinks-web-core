<script setup lang="ts">
import { computed, watch } from 'vue'
import ObjectOperationPanel from './ObjectOperationPanel.vue'
import type { ObjectContentEntry } from '../../object-capability/types'
import type { ObjectFunctionMetadata, ObjectReference } from '../../object-capability/types'
import type { DataCapabilityRuntime, OperationEvent, PersistedOperationBinding } from '../../data-capability/types'
import { useObjectPresentationRegistry } from '../../object-capability/useObjectPresentationRegistry'
import { objectMemberPresentation } from '../../object-capability/presentations'
const props = defineProps<{ entry?: ObjectContentEntry; object?: ObjectReference; runtime: () => DataCapabilityRuntime | undefined }>()
const emit = defineEmits<{ close: []; operation: [event: OperationEvent] }>()
const registry = useObjectPresentationRegistry()
const presentation = computed(() => props.entry?.presentation || (props.entry?.member && objectMemberPresentation(props.entry.member.ref, registry.value)))
const structured = computed(() => (props.entry?.member?.metadata as ObjectFunctionMetadata | undefined)?.inputs?.some(field => ['object', 'array'].includes(field.valueType.type)))
watch(() => {
  const member = props.entry?.member?.ref
  return member ? JSON.stringify([props.object?.type, props.object?.id, member.type, member.providerId, member.kind, member.id]) : ''
}, (value, previous) => {
  if (value && previous && value !== previous) emit('close')
})
</script>
<template>
  <a-modal :open="!!entry?.member" :title="entry?.member?.name" :width="structured ? 960 : 640" :footer="null" wrap-class-name="object-operation-dialog" centered destroy-on-close @cancel="$emit('close')">
    <component v-if="entry?.member" :is="presentation?.editor || ObjectOperationPanel" :object="object" :member="entry.member" :binding="entry.selection.binding as PersistedOperationBinding" :runtime="runtime" @close="$emit('close')" @operation="$emit('operation', $event)" />
  </a-modal>
</template>
<style>
.object-operation-dialog .ant-modal { padding-bottom:0; }
.object-operation-dialog .ant-modal-content { display:flex; flex-direction:column; max-height:calc(100dvh - 32px); }
.object-operation-dialog .ant-modal-header { flex:none; }
.object-operation-dialog .ant-modal-title { overflow-wrap:anywhere; }
.object-operation-dialog .ant-modal-body { display:flex; flex-direction:column; min-height:0; overflow:auto; overscroll-behavior:contain; }
</style>
