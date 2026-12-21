<script setup lang="ts">
import { computed, onErrorCaptured, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { DefaultDataCapabilityRegistry } from '../../data-capability/registry'
import { useDataCapabilityRequest } from '../../data-capability/request'
import type { DataCapabilityRuntime, PersistedOperationBinding } from '../../data-capability/types'
import { objectCapabilitiesApi } from '../../object-capability/api'
import { useFieldRenderers } from '../../field-renderers/useFieldRenderers'
import { resolveFieldRenderer } from '../../field-renderers/registry'
import { objectFormValueType } from '../../object-capability/editing'
import { objectValuePresentation } from '../../object-capability/presentations'
import { valueSemantics } from '../../object-capability/valueDisplay'
import { matchesCreation, supportsCreationInput } from '../../object-capability/creation'
import { creationOperation } from '../../object-capability/provider'
import { useObjectPresentationRegistry } from '../../object-capability/useObjectPresentationRegistry'
import { useObjectPresentationContext } from '../../object-capability/useObjectPresentationContext'
import type { ObjectCreationModel, ObjectCreationRef, ObjectMember } from '../../object-capability/types'
import type { ObjectPageHandle } from '../../types/object-page'
import ObjectOperationPanel from '../ObjectOverview/ObjectOperationPanel.vue'

const props = defineProps<{ creation: ObjectCreationRef; name: string; businessTypeId?: string
  initial?: Record<string, unknown>; active?: boolean; preview?: boolean }>()
const emit = defineEmits<{ complete: [outcome: 'accepted' | 'completed']; close: []; revoked: [] }>()
const zh = { unavailable: '暂时无法加载创建表单', retry: '重试', discard: '放弃本次填写的内容？', unknown: '提交结果未知，请先返回核对，避免重复提交。' }
const en = { unavailable: 'Creation form unavailable', retry: 'Retry', discard: 'Discard your changes?', unknown: 'Submission status unknown. Check the result before submitting again.' }
const ja = { unavailable: '作成フォームを読み込めません', retry: '再試行', discard: '入力内容を破棄しますか？', unknown: '送信結果が不明です。再送信する前に結果を確認してください。' }
const { t } = useI18n({ useScope: 'local', messages: { zh, en, ja, 'zh-CN': zh, 'en-US': en, 'ja-JP': ja } })
const request = useDataCapabilityRequest()
const context = useObjectPresentationContext(() => ({ object: undefined, member: undefined, field: undefined,
  businessTypeId: props.businessTypeId, preview: props.preview, active: props.active }))
const locked = computed(() => !!(context.value.preview || context.value.readonly || context.value.active === false))
const registry = useObjectPresentationRegistry(() => props.businessTypeId)
const custom = computed(() => registry.value.get(props.creation.objectType)?.create)
const renderers = useFieldRenderers()
const form = shallowRef<ObjectPageHandle>()
const panel = ref<InstanceType<typeof ObjectOperationPanel>>()
const failed = ref(false), unknown = ref(false), revision = ref(0)
const session = shallowRef<{ model: ObjectCreationModel; member: ObjectMember; initial: Record<string, unknown>
  binding: PersistedOperationBinding; runtime: DataCapabilityRuntime; complete: () => void; close: () => void }>()
const editorsReady = computed(() => {
  const fields = session.value?.model.metadata.inputs || []
  return fields.every(field => {
    const ui = field.expands?.ui as { renderer?: string; options?: Record<string, unknown> } | undefined
    const renderer = ui?.renderer || objectValuePresentation(props.creation.objectType,
      valueSemantics({ field }, field.valueType), registry.value)?.renderer
    if (!renderer) return true
    const resolved = resolveFieldRenderer(renderer, { property: { ...field, valueType: objectFormValueType(field.valueType) },
      path: [field.id], options: ui?.options }, renderers.value)
    return resolved.status === 'available' && !!resolved.definition.editor
  })
})
let needsBusinessForm = false
watch([() => props.creation, () => props.businessTypeId, custom, revision], async ([ref, , registration], previous, cleanup) => {
  const controller = new AbortController()
  let runtime: DataCapabilityRuntime | undefined
  cleanup(() => { controller.abort(); void runtime?.dispose() })
  session.value = undefined
  // An already opened business form can never turn into a generic write after withdrawal.
  if (ref !== previous[0]) {
    needsBusinessForm = false
    unknown.value = false
  }
  if (registration !== undefined) needsBusinessForm = true
  failed.value = needsBusinessForm && !registration
  if (failed.value) return
  try {
    const model = await objectCapabilitiesApi({ request }).creation(ref.objectType, controller.signal)
    if (controller.signal.aborted) return
    if (!matchesCreation(ref, model)) { emit('revoked'); return }
    const fields = model.metadata.inputs || []
    if (!registration && !supportsCreationInput(fields)) { failed.value = true; return }
    const initial = Object.fromEntries(fields.filter(field => Object.hasOwn(props.initial || {}, field.id))
      .map(field => [field.id, props.initial![field.id]]))
    const { member, definition } = creationOperation(model, props.name)
    const local = new DefaultDataCapabilityRegistry()
    local.operations.register(definition)
    runtime = local.createRuntime({ request, runtimeId: crypto.randomUUID() })
    session.value = {
      member, model, runtime, initial,
      binding: { version: 1, operation: { capabilityId: definition.id, version: 1 }, input: initial },
      complete() {
        if (controller.signal.aborted || locked.value || unknown.value) return
        controller.abort()
        emit('complete', model.operation.completion)
      },
      close() { if (!controller.signal.aborted) emit('close') }
    }
  } catch (error) {
    if (!controller.signal.aborted) rejected(error, false)
  }
}, { immediate: true })
function rejected(error: unknown, dispatched: boolean) {
  const failure = error as { status?: number; response?: { status?: number } }
  const status = failure?.response?.status || failure?.status
  if (status === 401 || status === 403) emit('revoked')
  else if (!dispatched) failed.value = true
  else if (!status || status === 408 || status >= 500) unknown.value = true
}
onErrorCaptured(() => { failed.value = true; return false })
async function beforeLeave() {
  if (panel.value?.busy) return false
  if (form.value?.beforeLeave) return form.value.beforeLeave()
  return !panel.value?.dirty || window.confirm(t('discard'))
}
defineExpose({ beforeLeave })
</script>
<template>
  <a-alert v-if="failed || (!custom && !editorsReady)" type="warning" show-icon :message="t('unavailable')">
    <template #action><a-button type="link" @click="revision++">{{ t('retry') }}</a-button></template>
  </a-alert>
  <a-skeleton v-else-if="!session" active />
  <component v-else-if="custom" :is="custom.component" ref="form" :model="session.model" :initial="session.initial"
    :object-type="creation.objectType" :business-type-id="businessTypeId" :active="!locked" :preview="!!(context.preview || context.readonly)"
    :complete="session.complete" :cancel="session.close" />
  <template v-else>
    <a-alert v-if="unknown" type="warning" show-icon :message="t('unknown')" />
    <ObjectOperationPanel ref="panel" :member="session.member" :binding="session.binding"
      :runtime="() => session?.runtime" :context="{ readonly: unknown }"
      @operation="event => event.type === 'completed' && session?.complete()" @dispatch-error="rejected($event, true)" @close="session.close" />
  </template>
</template>
