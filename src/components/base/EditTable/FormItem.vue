<template>
  <a-tooltip
    v-if="errorState.visible"
    color="#ffffff"
    :get-popup-container="popContainer"
    :arrowPointAtCenter="true"
    v-model:open="visible"
    @open-change="(v) => (visible = v)"
  >
    <template #title>
      <span style="color: #1d2129">{{ errorState.message }}</span>
    </template>
    <div :class="['jetlinks-table-form-error-target', hashId, 'hashId']"></div>
  </a-tooltip>
  <div
    :id="eventKey"
    style="position: relative"
    :class="{ 'jetlinks-edit-table-form-has-error': errorState.message, [hashId]: true }"
  >
    <slot />
  </div>
</template>

<script setup lang="ts">
import type { FormItemProps as Props } from './useEditField'
import { useEditField } from './useEditField'
defineOptions({
  name: 'JEditTableFormItem'
})

const props = withDefaults(defineProps<Props>(), {
  name: undefined,
  required: false,
  rules: () => []
})

const emit = defineEmits<{
  (e: 'change'): void
}>()

const {
  hashId,
  visible,
  errorState,
  eventKey,
  popContainer,
  validateField,
  validateRules,
  showErrorTip,
  hideErrorTip
} = useEditField(props, emit)

// 暴露方法
defineExpose({
  validate: validateField,
  validateRules,
  showErrorTip,
  hideErrorTip
})
</script>
