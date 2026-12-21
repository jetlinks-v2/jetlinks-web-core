<script setup lang="ts">
import { computed, onMounted, ref, toRef, watch } from 'vue'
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

const props = defineProps<ObjectOperationViewProps>()
const context = useObjectPresentationContext(() => ({ ...props.context, ...(props.object ? { object: props.object } : {}), member: props.member }))
const disabled = computed(() => context.value.preview || context.value.readonly || context.value.active === false)
const emit = defineEmits<{ dispatchError: [error: unknown]; operation: [event: OperationEvent]; close: [] }>()
const { t } = useI18n({ useScope: 'local', messages: objectOverviewMessages })
const { input, prepared, resolvedInput, impacts, busy, failed, failure, warning, warningMessage, result, completed, prepare, execute, revise, reset } = useObjectOperation(toRef(props, 'binding'), () => props.runtime(), event => emit('operation', event), error => emit('dispatchError', error))
const parameters = ref<InstanceType<typeof ObjectParameters>>()
defineExpose({ busy, dirty: computed(() => !!parameters.value?.dirty || Object.keys(input.value).length > 0) })
const metadata = computed(() => props.member.metadata as ObjectFunctionMetadata)
const fields = computed(() => metadata.value.inputs || [])
const memory = computed(() => operationInputMemory(props.object, props.member, props.binding))
const restored = ref(false)
watch(() => memory.value.key, () => {
  reset()
  const previous = memory.value.read()
  restored.value = Object.keys(previous).length > 0
  input.value = { ...previous, ...input.value }
}, { immediate: true })
function forgetInput() { memory.value.forget(); reset(); restored.value = false }
function confirm() { if (disabled.value) return; const preference = memory.value, values = input.value; if (execute()) preference.remember(values) }
const editableFields = computed(() => fields.value.filter(field => {
  const value = props.binding?.input?.[field.id]
  return !isValueBinding(value) || value.kind === 'literal'
}))
watch(() => JSON.stringify([props.object?.type, props.object?.id, context.value.businessTypeId]), (next, previous) => { if (previous && next !== previous) reset() })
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
      <ObjectParameters v-if="(resolvedInput ? fields : editableFields).length" ref="parameters" :fields="resolvedInput ? fields : editableFields" :model-value="requestInput" :object="object" :member="member" :readonly="!!resolvedInput || completed || result !== undefined || disabled" :disabled="busy" @update:model-value="input = $event" />
      <p v-if="!resolvedInput && fields.length !== editableFields.length" class="object-operation__description">{{ t('boundParameters', { count: fields.length - editableFields.length }) }}</p>
      <p v-else-if="busy && !prepared" class="object-operation__description" role="status">{{ t('preparing') }}</p>
      <p v-if="prepared && !busy" class="object-operation__review">{{ t('operationReview') }}</p>
      <a-alert v-if="failed" :message="failure || t('actionFailed')" type="error" show-icon />
      <a-alert v-if="warning" :message="warningMessage || t('actionWarning')" type="warning" show-icon />
      <p v-else-if="completed" class="object-operation__feedback" role="status">{{ t('operationEnded') }}</p>
      <div v-if="result !== undefined" class="object-operation__result"><h4>{{ t('operationResult') }}</h4><ObjectMemberValue :value="result" :member="member" :object="object" default-expanded /></div>
    </div>
    <footer class="object-operation__actions">
      <a-button type="text" @click="emit('close')">{{ t('closeOperation') }}</a-button>
      <a-button v-if="editableFields.length && (prepared && !busy || completed || result !== undefined || failed && resolvedInput)" type="text" :disabled="busy" @click="revise">{{ t('adjustParameters') }}</a-button>
      <a-button v-if="!prepared" type="primary" :loading="busy" :disabled="disabled" @click="review">{{ t('reviewOperation', { name: member.name || member.ref.id }) }}</a-button>
      <a-button v-else type="primary" :loading="busy" :disabled="disabled" @click="confirm">{{ t('confirmOperation', { name: member.name || member.ref.id }) }}</a-button>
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
