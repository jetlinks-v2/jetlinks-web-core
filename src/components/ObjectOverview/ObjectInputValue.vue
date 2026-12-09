<script setup lang="ts">
import MetadataValueItem from '../MetadataValueItem/index.vue'
import { computed, ref, watch, onErrorCaptured } from 'vue'
import ObjectArrayInput from './ObjectArrayInput.vue'
import ObjectFileInput from './ObjectFileInput.vue'
import { isFileValueType } from '../../object-capability/fileValue'
import { useObjectInputValidation } from '../../object-capability/useObjectInputValidation'
import { useObjectPresentationRegistry } from '../../object-capability/useObjectPresentationRegistry'
import { objectValuePresentation } from '../../object-capability/presentations'
import { childValueContext, valueSemantics } from '../../object-capability/valueDisplay'
import { useI18n } from 'vue-i18n'
import { i18nText } from '../I18n/text'
import type { I18nMessages } from '../I18n/types'
import type { ObjectPropertyMetadata, ObjectValueContext } from '../../object-capability/types'
const props = defineProps<{ field: ObjectPropertyMetadata; modelValue?: unknown; context?: ObjectValueContext }>()
const registry = useObjectPresentationRegistry()
const { locale } = useI18n()
const fieldName = (field: ObjectPropertyMetadata) =>
  i18nText(field.name || field.id, (field.expands?.i18nMessages as I18nMessages | undefined)?.name, locale.value)
const context = computed(() => ({ ...props.context, field: props.field }))
const presentation = computed(() =>
  objectValuePresentation(
    context.value.object?.type || context.value.member?.ref.type,
    valueSemantics(context.value, props.field.valueType),
    registry.value
  )
)
const failed = ref(false)
onErrorCaptured(() => {
  if (presentation.value?.editor && !failed.value) {
    failed.value = true
    validation('custom')
    return false
  }
})
watch(presentation, () => {
  failed.value = false
  validation('custom')
})
const emit = defineEmits<{ 'update:modelValue': [value: unknown]; validation: [error: string | undefined] }>()
const { validation } = useObjectInputValidation(error => emit('validation', error))
type InputValue = string | number | boolean | Record<string, unknown> | unknown[] | undefined
const fieldValue = (id: string) => (props.modelValue as Record<string, unknown> | undefined)?.[id]
function update(id: string, value: unknown) {
  emit('update:modelValue', { ...((props.modelValue as Record<string, unknown>) || {}), [id]: value })
}
</script>
<template>
  <component
    v-if="presentation?.editor && !failed"
    :is="presentation.editor"
    :field="field"
    :context="context"
    :model-value="modelValue"
    @update:model-value="emit('update:modelValue', $event)"
    @validation="validation('custom', $event)"
  />
  <ObjectFileInput
    v-else-if="isFileValueType(field.valueType)"
    :model-value="modelValue"
    @update:model-value="emit('update:modelValue', $event)"
    @validation="validation('file', $event)"
  />
  <ObjectArrayInput
    v-else-if="field.valueType.type === 'array'"
    :field="field"
    :context="context"
    :model-value="modelValue"
    @update:model-value="emit('update:modelValue', $event)"
    @validation="validation('items', $event)"
  />
  <div
    v-else-if="field.valueType.type === 'object' && field.valueType.properties?.length"
    class="object-input-fields"
  >
    <label
      v-for="child in field.valueType.properties"
      :key="child.id"
    >
      <span>{{ fieldName(child) }}</span>
      <ObjectInputValue
        :field="child"
        :context="childValueContext(context, child.id, child)"
        :model-value="fieldValue(child.id)"
        @update:model-value="update(child.id, $event)"
        @validation="validation(child.id, $event)"
      />
    </label>
  </div>
  <MetadataValueItem
    v-else
    :item="field"
    :model-value="modelValue as InputValue"
    @update:model-value="emit('update:modelValue', $event)"
  />
</template>
<style scoped>
.object-input-fields {
  display: grid;
  gap: 12px;
}
.object-input-fields > label {
  display: grid;
  gap: 6px;
}
.object-input-fields > label > span {
  color: var(--ant-color-text-secondary, inherit);
  font-size: 12px;
}
</style>
