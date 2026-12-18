<template>
  <a-modal
      visible
      :confirm-loading="loading"
      @cancel="onClose"
      @ok="onSave"
      :title="title"
  >
    <div style="max-height: 31.25rem; overflow-y: auto">
      <Form ref="formRef" v-bind="omit(props, 'title')">
        <template v-for="(_, key) in slots" :key="key" #[key]="slotProps">
          <slot :name="key" v-bind="slotProps"></slot>
        </template>
      </Form>
    </div>
  </a-modal>
</template>

<script setup lang="ts">
import { useSlots } from 'vue'
import { omit } from 'lodash-es'
import Form from './Form.vue'
import { useEditDialog, type EditDialogProps } from './useEditDialog'

const props = withDefaults(defineProps<EditDialogProps>(), {
  layout: 'vertical', schema: () => [], data: () => ({})
})
const emit = defineEmits<{ close: []; save: [] }>()
const slots = useSlots()
const { loading, formRef, onClose, onSave } = useEditDialog(props, emit)
</script>
