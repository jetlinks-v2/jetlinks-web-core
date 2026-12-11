<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import EntityFormExtensions from '../src/entity-form/EntityFormExtensions.vue'
import { bindEntityProperties } from '../src/entity-form/model'
import { createMetadataForm } from '../src/components/Form/metadata'
import { useFormLocale } from '../src/components/Form/locale'
import type { FormValues } from '../src/components/Form/types'
import type { ObjectPageProps } from '../src/types/object-page'
import type { ObjectReference } from '../src/object-capability/types'
import type { FormPropertyMetadata } from '../src/components/Form/metadata'
import { fixtureRequest } from './spaceProfileFixtures'

const props = defineProps<ObjectPageProps>()
const { t } = useFormLocale()
const emit = defineEmits<{ 'dirty-change': [dirty: boolean]; open: [object: ObjectReference] }>()
const form = ref<InstanceType<typeof EntityFormExtensions>>()
const values = ref<FormValues>({}), editable = ref(false), failure = ref(''), loading = ref(false)
const properties = ref<FormPropertyMetadata[]>([])
const record = computed(() => props.profile?.profile.record || props.object)
const bindings = computed(() => bindEntityProperties(properties.value, record.value.id))
const access = computed(() => Object.fromEntries(bindings.value.map(binding => [binding.key, editable.value ? 'write' as const : 'read' as const])))
async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  return fixtureRequest('/fire-archives/' + path, method, body)
}
watch(() => [record.value?.id, props.refreshKey] as const, async ([id]) => {
  values.value = {}; properties.value = []; editable.value = false; failure.value = ''
  if (!id) return
  loading.value = true
  try {
    const result = await request<{ record: { id: string; contact: string | null }; editable: boolean; properties: FormPropertyMetadata[] }>(encodeURIComponent(id))
    if (record.value?.id !== id) return
    values.value = { contact: result.record.contact }; properties.value = result.properties; editable.value = result.editable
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
    <EntityFormExtensions ref="form" point="entity:test-fire-archive:information" mode="update"
      :bindings="bindings" :values="values" :access="access" :readonly="preview || !active || !editable" :context="{ subject: record }"
      :show-actions="!profile" hide-single-section-title field-layout="inline" :submit="submit" @dirty-change="emit('dirty-change', $event)" />
    </template>
  </a-spin>
</template>
