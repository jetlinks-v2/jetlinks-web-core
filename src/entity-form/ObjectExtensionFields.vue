<script setup lang="ts">
import { computed, ref, toRef, watch } from 'vue'
import { Alert, Button, Modal, Spin } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import EntityFormExtensions from './EntityFormExtensions.vue'
import { useObjectInformation } from './useObjectInformation'

const props = defineProps<{
  type: string
  id: string
  writable?: boolean
  hideSingleSectionTitle?: boolean
  fieldLayout?: 'stack' | 'inline'
  autoSave?: boolean
}>()
const emit = defineEmits<{ saved: [] }>()
const { t } = useI18n({ useScope: 'local', messages: {
  zh: { retry: '重新加载', discard: '放弃未保存的扩展资料修改？', leave: '放弃修改', stay: '继续编辑' },
  en: { retry: 'Reload', discard: 'Discard unsaved field changes?', leave: 'Discard', stay: 'Continue editing' },
} })
const form = ref<InstanceType<typeof EntityFormExtensions>>()
const dirty = ref(false)
const writable = computed(() => !!props.writable)
const { bindings, values, access, loading, saving, error, load, save } = useObjectInformation(
  props.type, toRef(props, 'id'), computed(() => writable.value ? 'update' : 'view'), writable)
const canEdit = computed(() => Object.values(access.value).includes('write'))
watch(() => props.id, () => { dirty.value = false })
async function beforeLeave() {
  if (saving.value) return false
  if (!dirty.value) return true
  return new Promise<boolean>(resolve => Modal.confirm({ title: t('discard'), okText: t('leave'), cancelText: t('stay'),
    onOk: () => { form.value?.restore(); dirty.value = false; resolve(true) }, onCancel: () => resolve(false) }))
}
async function refresh() {
  if (await beforeLeave()) await load()
}
function onChange(patch: Record<string, unknown>) {
  if (!props.autoSave || !canEdit.value || saving.value || !Object.keys(patch).length) return
  void form.value?.save()
}
function onSaved() {
  dirty.value = false
  emit('saved')
}
defineExpose({ beforeLeave, refresh })
</script>

<template>
  <Alert v-if="error" type="warning" :message="error" show-icon>
    <template #action><Button size="small" @click="load">{{ t('retry') }}</Button></template>
  </Alert>
  <Spin v-else-if="loading || bindings.length" :spinning="loading">
    <EntityFormExtensions v-if="bindings.length" :key="id" ref="form"
      :point="`entity:${type}:information`" :context="{ subject: { type, id } }"
      :mode="canEdit ? 'update' : 'view'" :readonly="!canEdit" :show-actions="canEdit && !autoSave"
      :hide-single-section-title="hideSingleSectionTitle" :field-layout="fieldLayout"
      :bindings="bindings" :values="values" :access="access" :submit="save"
      @change="onChange" @dirty-change="dirty = $event" @saved="onSaved" />
  </Spin>
</template>
