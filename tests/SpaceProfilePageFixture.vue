<script setup lang="ts">
import { computed, ref } from 'vue'
import EntityFormExtensions from '../src/entity-form/EntityFormExtensions.vue'
import { bindEntityProperties } from '../src/entity-form/model'
import { createMetadataForm } from '../src/components/Form/metadata'
import { useFormLocale } from '../src/components/Form/locale'
import type { FormValues } from '../src/components/Form/types'
import type { ObjectPageProps } from '../src/types/object-page'

const props = defineProps<ObjectPageProps>()
const emit = defineEmits<{ 'dirty-change': [dirty: boolean] }>()
const form = ref<InstanceType<typeof EntityFormExtensions>>()
const { t } = useFormLocale()
const profile = computed(() => props.profile!.profile)
const bindings = computed(() => bindEntityProperties(profile.value.properties, profile.value.id))
const access = computed(() => Object.fromEntries(bindings.value.map(binding => [binding.key,
  profile.value.writeFields.includes(binding.property.id) ? 'write' as const : 'read' as const])))
async function save(patch: FormValues) {
  const saved = await props.profile!.save(patch)
  return { values: createMetadataForm(bindings.value, saved.values, { access: access.value, message: t }).values }
}
defineExpose({ save: () => form.value?.save(), restore: () => form.value?.restore(),
  saving: computed(() => form.value?.saving ?? false) })
</script>
<template>
  <div class="property-profile-page">
    <p>负责此空间日常维护的联系信息</p>
    <EntityFormExtensions ref="form" point="entity:space:information" mode="update" :business-type-id="profile.businessTypeId"
      :context="{ subject: object, application: { id: profile.id, businessTypeId: profile.businessTypeId, modelRevision: profile.modelRevision } }"
      :bindings="bindings" :values="profile.values" :access="access" :readonly="preview || !profile.writeFields.length"
      :show-actions="false" hide-single-section-title field-layout="inline" :submit="save" @dirty-change="emit('dirty-change', $event)" />
  </div>
</template>
<style scoped>
p { margin:0 0 var(--space-3, 12px); color:var(--jet-theme-text-secondary); }
</style>
