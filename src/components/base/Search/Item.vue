<script setup lang="ts">
import { Select } from 'ant-design-vue'
import { typeOptions } from './setting'
import { searchItemProps, useSearchItem } from './useSearchItem'
defineOptions({ name: 'JSearchItem' })
const props = defineProps(searchItemProps)
const emit = defineEmits(['update:value', 'update:termType', 'update:type', 'update:column'])
const {
  termsModel,
  contextLocale,
  hashId,
  targetComponents,
  valueOptions,
  columnOptions,
  termTypeOptions,
  onColumnChange,
  onTermTypeChange,
  onValueChange,
  onTypeChange
} = useSearchItem(props, emit)
</script>

<template>
  <div :class="['JSearch-item', hashId]">
    <div
      v-if="onlyValue"
      class="JSearch-item--label"
      :style="{ minWidth: `${labelWidth}px` }"
    >
      {{ targetComponents.label }}
    </div>
    <template v-else>
      <div
        v-if="expand"
        class="JSearch-item--type"
      >
        <Select
          v-if="index !== 1 && index !== 4"
          v-model:value="termsModel.type"
          :options="typeOptions(contextLocale)"
          style="width: 100%"
          @change="onTypeChange"
        />
        <span v-else>
          {{ index === 1 ? contextLocale.item.firstGroup : contextLocale.item.secondGroup }}
        </span>
      </div>
      <div class="JSearch-item--column">
        <Select
          :value="typeof termsModel.column === 'object' ? String(termsModel.column) : termsModel.column"
          :placeholder="contextLocale.item.placeholder"
          :options="columnOptions"
          style="width: 100%"
          @change="onColumnChange"
        />
      </div>
      <div class="JSearch-item--termType">
        <Select
          v-model:value="termsModel.termType"
          :placeholder="contextLocale.item.placeholder"
          :options="termTypeOptions"
          style="width: 100%"
          @change="onTermTypeChange"
        />
      </div>
    </template>
    <div class="JSearch-item--value">
      <component
        :is="targetComponents.name"
        allow-clear
        style="width: 100%; min-width: 80px"
        v-bind="targetComponents.props"
        :options="!['treeSelect', 'tree'].includes(targetComponents.type ?? '') && valueOptions"
        :treeData="['treeSelect', 'tree'].includes(targetComponents.type ?? '') && valueOptions"
        v-model:value="termsModel.value"
        @change="onValueChange"
      />
    </div>
  </div>
</template>
