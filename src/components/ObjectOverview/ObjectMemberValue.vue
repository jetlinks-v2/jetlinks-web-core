<script setup lang="ts">
import { computed, onErrorCaptured, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import ObjectDataView from './ObjectDataView.vue'
import { objectOverviewMessages } from './messages'
import type { ObjectFunctionMetadata, ObjectMember, ObjectMemberPresentation, ObjectPropertyMetadata, ObjectReference } from '../../object-capability/types'
import { memberValueType, presentationValue } from '../../object-capability/valueDisplay'
import { useObjectPresentationRegistry } from '../../object-capability/useObjectPresentationRegistry'
import { objectMemberPresentation } from '../../object-capability/presentations'
import { useObjectPresentationContext } from '../../object-capability/useObjectPresentationContext'
import type { ObjectValueContext } from '../../object-capability/types'

const props = withDefaults(defineProps<{ value: unknown; object?: ObjectReference; context?: ObjectValueContext; member?: ObjectMember; metadata?: ObjectPropertyMetadata | ObjectFunctionMetadata; presentation?: ObjectMemberPresentation; compact?: boolean; live?: boolean; emptyText?: string; defaultExpanded?: boolean }>(), { defaultExpanded: undefined })
defineEmits<{ open: [object: ObjectReference] }>()
const context = useObjectPresentationContext(() => ({ ...props.context, ...(props.object ? { object: props.object } : {}),
  ...(props.member ? { member: props.member } : {}), ...(props.metadata || props.context?.field || props.member?.metadata ? { field: props.metadata || props.context?.field || props.member?.metadata } : {}) }))
const registry = useObjectPresentationRegistry(() => context.value.businessTypeId)
const resolvedPresentation = computed(() => props.presentation || (props.member && objectMemberPresentation(props.member.ref, registry.value)))
const field = computed(() => props.metadata || props.member?.metadata)
const valueType = computed(() => memberValueType(field.value))
const { t } = useI18n({ useScope: 'local', messages: objectOverviewMessages })
const failed = ref(false)
// Function endpoints wrap emitted outputs in a stream array; property arrays are values themselves.
const values = computed(() => props.member && props.member.ref.kind !== 'property' && Array.isArray(props.value) ? props.value : [props.value])
onErrorCaptured(() => { failed.value = true; return false })
watch(() => [resolvedPresentation.value?.component, props.value], () => { failed.value = false })
</script>
<template>
  <template v-for="(item, index) in values" :key="index">
    <component v-if="item != null && valueType?.type !== 'password' && resolvedPresentation?.component && !failed" :is="resolvedPresentation.component" :member="member" :metadata="field" :context="context" :value="presentationValue(item, valueType)" v-bind="live === undefined ? {} : { live }" @open="!context.preview && $emit('open', $event)"><template v-if="$slots.actions" #actions><slot name="actions" /></template></component>
    <ObjectDataView v-else :value="item" :metadata="valueType" :context="context" :compact="compact" :empty-text="emptyText" :default-expanded="defaultExpanded" @open="!context.preview && $emit('open', $event)" />
    <slot v-if="index === 0 && (item == null || valueType?.type === 'password' || !resolvedPresentation?.component || failed)" name="actions" />
  </template>
  <ObjectDataView v-if="!values.length" :value="[]" :compact="compact" />
  <small v-if="failed" class="object-member-value__unavailable">{{ t('unavailable') }}</small>
</template>
<style scoped>
.object-member-value__unavailable { color: var(--ant-color-text-tertiary, inherit); }
</style>
