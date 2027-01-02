<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, toRef, useSlots, watch } from 'vue'
import { isEqual } from 'lodash-es'
import { useI18n } from 'vue-i18n'
import ObjectParameters from './ObjectParameters.vue'
import ObjectMemberValue from './ObjectMemberValue.vue'
import type { ObjectFunctionMetadata, ObjectOperationViewProps } from '../../object-capability/types'
import type { OperationEvent } from '../../data-capability/types'
import { useObjectOperation } from '../../object-capability/useObjectOperation'
import { objectOverviewMessages } from './messages'
import { isValueBinding } from '../../data-capability/utils'
import { operationInputMemory } from '../../object-capability/operationInputMemory'
import { useObjectPresentationContext } from '../../object-capability/useObjectPresentationContext'

const props = defineProps<ObjectOperationViewProps & { lockCloseWhileBusy?: boolean }>()
const context = useObjectPresentationContext(() => ({ ...props.context, ...(props.object ? { object: props.object } : {}), member: props.member }))
const disabled = computed(() => context.value.preview || context.value.readonly || context.value.active === false)
const emit = defineEmits<{ operation: [event: OperationEvent]; close: []; busy: [value: boolean] }>()
const { t } = useI18n({ useScope: 'local', messages: objectOverviewMessages })
const { input, prepared, resolvedInput, impacts, busy, failed, failure, failureKind, warning, warningMessage, result, completed, prepare, execute, revise, reset } = useObjectOperation(toRef(props, 'binding'), () => props.runtime(), event => emit('operation', event))
const slots = useSlots()
const outcome = computed(() => !!slots.outcome && (completed.value || failed.value || warning.value))
watch(busy, value => emit('busy', value), { flush: 'sync' })
const parameters = ref<InstanceType<typeof ObjectParameters>>()
const metadata = computed(() => props.member.metadata as ObjectFunctionMetadata)
const fields = computed(() => metadata.value.inputs || [])
const memory = computed(() => operationInputMemory(props.object, props.member, props.binding))
const restored = ref(false)
// 编辑器中的草稿和复核时已接收的值各自保留。恢复上次参数本身不算编辑。
const editing = ref(false)
const initial = shallowRef(input.value)
const dirty = computed(() => !completed.value && (editing.value || !isEqual(input.value, initial.value)))
const blocking = computed(() => busy.value && !completed.value)
defineExpose({ dirty, busy: blocking })
function resetInput() {
  reset()
  editing.value = false
  initial.value = input.value
}
watch(() => memory.value.key, () => {
  resetInput()
  const previous = memory.value.read()
  restored.value = Object.keys(previous).length > 0
  initial.value = input.value = { ...previous, ...input.value }
}, { immediate: true })
function forgetInput() { memory.value.forget(); resetInput(); restored.value = false }
function confirm() { if (disabled.value) return; const preference = memory.value, values = input.value; if (execute()) preference.remember(values) }
const editableFields = computed(() => fields.value.filter(field => {
  const value = props.binding?.input?.[field.id]
  return !isValueBinding(value) || value.kind === 'literal'
}))
watch(() => JSON.stringify([props.object?.type, props.object?.id, context.value.businessTypeId]), (next, previous) => { if (previous && next !== previous) resetInput() })
const requestInput = computed(() => resolvedInput.value || input.value)
function impactLabel(value: unknown) {
  if (value && typeof value === 'object') {
    if ('name' in value && typeof value.name === 'string' && value.name) return value.name
    if ('id' in value && typeof value.id === 'string') return value.id
  }
  return t('unknown')
}
async function review() {
  if (disabled.value) return
  if (!resolvedInput.value && parameters.value) {
    const values = parameters.value.accept()
    if (!values) return
    input.value = values
  }
  await prepare()
}
onMounted(() => { if (!editableFields.value.length && !disabled.value) void prepare() })
</script>
<template>
  <section class="object-operation" :aria-label="member.name">
    <div class="object-operation__content">
      <div v-if="impacts.length || object" class="object-operation__target">
        <span>{{ t(impacts.length ? 'target' : 'currentObject') }}</span>
        <strong v-for="(impact, index) in impacts.length ? impacts : [object]" :key="index">{{ impactLabel(impact) }}</strong>
      </div>
      <p v-if="member.description" class="object-operation__description">{{ member.description }}</p>
      <p v-if="restored && !resolvedInput" class="object-operation__description">{{ t('restoredParameters') }} <a-button type="text" size="small" :disabled="busy" @click="forgetInput">{{ t('resetParameters') }}</a-button></p>
      <ObjectParameters v-if="(resolvedInput ? fields : editableFields).length" ref="parameters" :fields="resolvedInput ? fields : editableFields" :model-value="requestInput" :object="object" :member="member" :readonly="!!resolvedInput || completed || result !== undefined || disabled" :disabled="busy" @dirty-change="editing = $event" @update:model-value="input = $event" />
      <p v-if="!resolvedInput && fields.length !== editableFields.length" class="object-operation__description">{{ t('boundParameters', { count: fields.length - editableFields.length }) }}</p>
      <p v-else-if="busy && !prepared" class="object-operation__description" role="status">{{ t('preparing') }}</p>
      <p v-if="prepared && !busy" class="object-operation__review">{{ t('operationReview') }}</p>
      <slot v-if="outcome" name="outcome" v-bind="{ completed, failed, failureKind, warning }" />
      <template v-else-if="!slots.outcome">
        <a-alert v-if="failed" :message="failureKind === 'rejected' ? t('deviceRejected') : failure || t('actionFailed')" type="error" show-icon />
        <a-alert v-if="warning" :message="warningMessage || t('actionWarning')" type="warning" show-icon />
        <p v-else-if="completed" class="object-operation__feedback" role="status">{{ t('operationEnded') }}</p>
        <div v-if="result !== undefined" class="object-operation__result"><h4>{{ t('operationResult') }}</h4><ObjectMemberValue :value="result" :member="member" :object="object" default-expanded /></div>
      </template>
    </div>
    <footer class="object-operation__actions">
      <a-button type="text" :disabled="(lockCloseWhileBusy && blocking) || (!!slots.outcome && busy)" @click="emit('close')">{{ t('closeOperation') }}</a-button>
      <template v-if="!outcome">
        <a-button v-if="editableFields.length && (prepared && !busy || completed || result !== undefined || failed && resolvedInput)" type="text" :disabled="busy" @click="revise">{{ t('adjustParameters') }}</a-button>
        <a-button v-if="!prepared" type="primary" :loading="busy" :disabled="disabled" @click="review">{{ t('reviewOperation', { name: member.name || member.ref.id }) }}</a-button>
        <a-button v-else type="primary" :loading="busy" :disabled="disabled" @click="confirm">{{ t('confirmOperation', { name: member.name || member.ref.id }) }}</a-button>
      </template>
    </footer>
  </section>
</template>
<style scoped>
.object-operation { display:flex; flex-direction:column; min-width:0; min-height:0; }
.object-operation__content { display:grid; gap:var(--space-4); min-width:0; min-height:0; overflow:auto; overscroll-behavior:contain; }
.object-operation__target { display:flex; align-items:baseline; flex-wrap:wrap; gap:var(--space-2) var(--space-3); }
.object-operation__target > span,.object-operation__description,.object-operation__review { color:var(--ink-2); font-size:var(--fs-12); }
.object-operation__description,.object-operation__review,.object-operation__feedback { margin:0; }
.object-operation__target strong { font-weight:500; overflow-wrap:anywhere; }
.object-operation__result { min-width:0; padding-block:var(--space-3); border-top:1px solid var(--line); }
.object-operation__result h4 { margin:0 0 var(--space-3); font-size:var(--fs-14); font-weight:500; }
.object-operation__actions { display:flex; flex:none; flex-wrap:wrap; justify-content:flex-end; align-items:center; gap:var(--space-2); margin-top:var(--space-4); padding-top:var(--space-3); border-top:1px solid var(--line); }
</style>
