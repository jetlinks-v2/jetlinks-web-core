<template>
  <div :class="['j-check-button', hashId]">
    <div
      v-for="item in options"
      :key="item.value"
      class="j-check-button-item"
      :class="[{ selected: selected.includes(item.value), disabled: disabled || item.disabled }, hashId]"
      @click="select(item.value, item)"
    >
      {{ item.label }}
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import useCheckButtonStyle from './style'
import { useChoice, type ChoiceProps } from '../useChoice'

defineOptions({ name: 'JCheckButton' })
const props = withDefaults(defineProps<ChoiceProps>(), { options: () => [] })
const emit = defineEmits(['select', 'change', 'update:value'])
const [, hashId] = useCheckButtonStyle(computed(() => 'j-check-button'))
const { selected, select } = useChoice(props, emit, true)
</script>
