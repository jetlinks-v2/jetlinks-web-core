<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import EntityFormExtensions from '../src/entity-form/EntityFormExtensions.vue'
import { bindEntityProperties } from '../src/entity-form/model'
import { createMetadataForm } from '../src/components/Form/metadata'
import { useFormLocale } from '../src/components/Form/locale'
import type { FormValues } from '../src/components/Form/types'
import type { ObjectPageProps } from '../src/types/object-page'
import type { ObjectReference } from '../src/object-capability/types'

const props = defineProps<ObjectPageProps>()
const { t } = useFormLocale()
const emit = defineEmits<{ 'dirty-change': [dirty: boolean]; open: [object: ObjectReference] }>()
const form = ref<InstanceType<typeof EntityFormExtensions>>()
const values = ref<FormValues>({}), editable = ref(false), failure = ref(''), loading = ref(false)
const record = computed(() => props.profile?.profile.record)
const bindings = computed(() => bindEntityProperties([{ id: 'contact', name: '联系人', valueType: { type: 'string' } }], record.value?.id || ''))
const access = computed(() => Object.fromEntries(bindings.value.map(binding => [binding.key, editable.value ? 'write' as const : 'read' as const])))
async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch('/test/space-domain/fire-archives/' + path, { method,
    headers: { Authorization: 'Bearer test-admin', 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body) })
  const payload = await response.json()
  if (!response.ok) throw new Error(payload.message || String(response.status))
  return payload.result
}
watch(() => [record.value?.id, props.refreshKey] as const, async ([id]) => {
  values.value = {}; editable.value = false; failure.value = ''
  if (!id) return
  loading.value = true
  try {
    const result = await request<{ record: { id: string; contact: string | null }; editable: boolean }>(encodeURIComponent(id))
    if (record.value?.id !== id) return
    values.value = { contact: result.record.contact }; editable.value = result.editable
  } catch (error) { if (record.value?.id === id) failure.value = String(error) }
  finally { if (record.value?.id === id) loading.value = false }
}, { immediate: true })
async function submit(patch: FormValues) {
  if (!record.value) throw new Error('Fire archive is unavailable')
  const saved = await request<{ id: string; contact: string | null }>(encodeURIComponent(record.value.id) + '/contact', 'PUT', { contact: patch.contact })
  values.value = { contact: saved.contact }
  return { values: createMetadataForm(bindings.value, values.value, { access: access.value, message: t }).values }
}
defineExpose({ save: () => form.value?.save(), restore: () => form.value?.restore(), saving: computed(() => form.value?.saving ?? false) })
</script>
<template>
  <a-spin :spinning="loading">
    <a-alert v-if="failure" type="warning" :message="failure" show-icon />
    <template v-else-if="record && !loading">
    <a-button v-if="!preview" type="link" :disabled="!active" @click="emit('open', record)">查看档案</a-button>
    <EntityFormExtensions ref="form" point="entity:test-fire-archive:information" mode="update"
      :bindings="bindings" :values="values" :access="access" :readonly="preview || !active || !editable" :context="{ subject: record }"
      :show-actions="false" hide-single-section-title field-layout="inline" :submit="submit" @dirty-change="emit('dirty-change', $event)" />
    </template>
  </a-spin>
</template>
