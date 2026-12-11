<script setup lang="ts">
import { computed, ref } from 'vue'
import EntityFormExtensions from '../src/entity-form/EntityFormExtensions.vue'
import { bindEntityProperties } from '../src/entity-form/model'
import { createMetadataForm } from '../src/components/Form/metadata'
import { useFormLocale } from '../src/components/Form/locale'
import type { FormValues } from '../src/components/Form/types'
import type { ObjectPageProps } from '../src/types/object-page'
import { objectBusinessProfileKey } from '../src/object-capability/business-profiles'

const props = defineProps<ObjectPageProps>()
const emit = defineEmits<{ 'dirty-change': [dirty: boolean] }>()
const form = ref<InstanceType<typeof EntityFormExtensions>>()
const { t } = useFormLocale()
const profile = computed(() => props.profile!.profile)
const fields = computed(() => profile.value.typeBinding)
const bindings = computed(() => bindEntityProperties(fields.value?.properties || [], objectBusinessProfileKey(profile.value)))
const access = computed(() => Object.fromEntries(bindings.value.map(binding => [binding.key,
  fields.value?.writeFields.includes(binding.property.id) ? 'write' as const : 'read' as const])))
async function save(patch: FormValues) {
  if (!props.profile?.save) throw new Error('Type application fields are unavailable')
  const saved = await props.profile.save(patch)
  return { values: createMetadataForm(bindings.value, saved.values, { access: access.value, message: t }).values }
}
defineExpose({ save: () => form.value?.save(), restore: () => form.value?.restore(),
  saving: computed(() => form.value?.saving ?? false) })
</script>
<template>
  <div class="property-profile-page">
    <p>负责此空间日常维护的联系信息</p>
    <EntityFormExtensions v-if="fields" ref="form" point="entity:space:information" mode="update" :business-type-id="fields.businessTypeId"
      :context="{ subject: object, application: { id: profile.id, businessTypeId: fields.businessTypeId, modelRevision: fields.modelRevision } }"
      :bindings="bindings" :values="fields.values" :access="access" :readonly="preview || !fields.writeFields.length"
      :show-actions="false" hide-single-section-title field-layout="inline" :submit="save" @dirty-change="emit('dirty-change', $event)" />
  </div>
</template>
<style scoped>
p { margin:0 0 var(--space-3, 12px); color:var(--jet-theme-text-secondary); }
</style>
