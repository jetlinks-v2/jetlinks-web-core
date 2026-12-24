<template>
  <div
    :class="['j-card-select', hashId]"
    :style="CardSelectStyle"
  >
    <div
      v-for="item in options"
      :key="item.value"
      :class="{
        'j-card-select-item': true,
        disabled: disabled || item.disabled,
        active: selectKeys.includes(item.value),
        [hashId]: true
      }"
      @click="() => handleSelect(item.value, item)"
    >
      <slot
        name="itemRender"
        :node="item"
      >
        <div :class="['j-card-select-item-content', hashId]">
          <div :class="['j-card-select-title', hashId]">
            {{ item.label }}
          </div>
          <div :class="['j-card-select-describe', hashId]">
            {{ item.describe }}
          </div>
        </div>
      </slot>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import useCardSelectStyle from './style'
import { useChoice, type ChoiceProps } from '../useChoice'

defineOptions({ name: 'JCardSelect' })
const props = withDefaults(defineProps<ChoiceProps & { layout?: string; column?: number; itemLayout?: string }>(), {
  layout: 'horizontal',
  itemLayout: 'horizontal',
  column: 3,
  options: () => []
})
const emit = defineEmits(['select', 'change', 'update:value'])
const [, hashId] = useCardSelectStyle(computed(() => 'j-card-select'))
const { selected: selectKeys, select: handleSelect } = useChoice(props, emit, false)
const CardSelectStyle = computed(() => ({
  gridTemplateColumns: 'repeat(' + (props.column > 0 && props.layout === 'horizontal' ? props.column : 1) + ', 1fr)'
}))
</script>
