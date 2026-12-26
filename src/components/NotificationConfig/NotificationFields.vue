<template>
  <template v-for="section in sections" :key="section">
    <a-form-item v-for="field in metadata[section]" :key="field.id" :name="[section, field.id]"
      :label="field.name || field.id" :rules="field.type === 'int'
        ? [{ required: true, type: 'integer' }]
        : [{ required: true, whitespace: true, max: 256 }]">
      <a-input-number v-if="field.type === 'int'" :value="values(section)[field.id] as number | undefined"
        :disabled="disabled" :precision="0" @update:value="update(section, field.id, $event)" />
      <a-auto-complete v-else-if="section === 'template' && suggestions?.[field.id]" :options="suggestions[field.id]"
        :value="template[field.id]" :placeholder="placeholders?.[field.id]" :disabled="disabled"
        @update:value="update(section, field.id, String($event ?? ''))" />
      <component v-else :is="field.type === 'password' ? 'a-input-password' : 'a-input'"
        :autocomplete="field.type === 'password' ? 'new-password' : 'off'" :disabled="disabled"
        :value="values(section)[field.id]" :maxlength="256" :placeholder="placeholders?.[field.id]"
        @update:value="update(section, field.id, $event)" />
    </a-form-item>
  </template>
  <slot />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { NotificationConfigProps, NotificationValues } from './types'

const props = defineProps<NotificationConfigProps & {
  placeholders?: Record<string, string>
  suggestions?: Record<string, { value: string; label?: string }[]>
}>()
const configuration = defineModel<NotificationValues>('configuration')
const template = defineModel<Record<string, string>>('template', { required: true })
type Section = 'configuration' | 'template'
const sections = computed<Section[]>(() => configuration.value ? ['configuration', 'template'] : ['template'])
const values = (section: Section) => section === 'configuration' ? configuration.value! : template.value
function update(section: Section, key: string, value: string | number | null) {
  if (props.disabled) return
  if (section === 'configuration') configuration.value = { ...configuration.value, [key]: value ?? '' }
  else template.value = { ...template.value, [key]: String(value ?? '') }
}
</script>
