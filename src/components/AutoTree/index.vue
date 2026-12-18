<template>
  <Tree
    ref="treeRef"
    v-bind="{ ...$attrs, ...treeProps }"
    class="jet-tree"
    :class="{ 'jet-tree--compact': density === 'compact' }"
  >
    <template v-if="!$slots.switcherIcon && props.switcherIcon === undefined" #switcherIcon>
      <span class="jet-tree-arrow" aria-hidden="true" />
    </template>
    <template v-for="(_, name) in $slots" #[name]="slotProps">
      <slot :name="name" v-bind="slotProps || {}" />
    </template>
  </Tree>
</template>

<script setup lang="ts">
import { Tree } from 'ant-design-vue'
import type { PropType } from 'vue'
import type { treeProps as nativeTreeProps } from 'ant-design-vue/es/tree/Tree'
import { useAutoTree } from './useAutoTree'

defineOptions({ name: 'AutoTree', inheritAttrs: false })

// 与当前 Ant Tree 共用属性定义和默认值，事件属性与 v-model 也直接传给原组件。
const props = defineProps({
  ...Tree.props as ReturnType<typeof nativeTreeProps>,
  density: String as PropType<'default' | 'compact'>,
})
const { treeRef, treeProps, treeApi } = useAutoTree(props)

// 避免原实例的 $props 类型覆盖包装层新增的 density，运行时仍完整代理。
defineExpose<Omit<typeof treeApi, '$props'>>(treeApi)
</script>
