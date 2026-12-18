<template>
  <EmptyRenderer>
    <template
      v-for="(_, name) in $slots"
      :key="name"
      #[name]="scope"
    >
      <slot
        :name="name"
        v-bind="scope || {}"
      ></slot>
    </template>
  </EmptyRenderer>
</template>

<script lang="ts" setup>
import { Empty } from 'ant-design-vue'
import { useConfigContextInject } from 'ant-design-vue/es/config-provider/context'
import { DefaultRenderEmpty } from 'ant-design-vue/es/config-provider/renderEmpty'
import { cloneVNode, h, inject, isVNode, provide, useAttrs } from 'vue'
import NoData from './image'
import { omit } from 'lodash-es'
import type { PropType, CSSProperties, FunctionalComponent } from 'vue'
import type { ConfigProviderInnerProps } from 'ant-design-vue/es/config-provider/context'
import { useLocaleReceiver } from '../LocaleReciver/index'

defineOptions({
  name: 'JEmpty',
  inheritAttrs: false
})

const attrs = useAttrs()
const [contextLocale] = useLocaleReceiver('Empty')
const { renderEmpty } = useConfigContextInject()

// 全局 renderEmpty 可能再次返回 JEmpty，同一渲染器在其子树中只调用一次。
const renderEmptyKey = 'jetlinks-empty-renderer'
const parentRenderEmpty = inject<ConfigProviderInnerProps['renderEmpty']>(renderEmptyKey, undefined)
provide(renderEmptyKey, renderEmpty)

const props = defineProps({
  description: {
    type: String
  },
  image: {
    type: String
  },
  imageStyle: {
    type: Object as PropType<CSSProperties>
  }
})

const EmptyRenderer: FunctionalComponent = (_, { slots }) => {
  const slotNames = Object.keys(slots)
  const hasLocalContent =
    props.description !== undefined ||
    props.image !== undefined ||
    props.imageStyle !== undefined ||
    slotNames.length > 0

  if (!hasLocalContent && renderEmpty && renderEmpty !== parentRenderEmpty) {
    const content = renderEmpty('Empty')
    // Ant Design Vue 的内置渲染器不覆盖 JetLinks 默认插画。
    if (content && !(isVNode(content) && content.type === DefaultRenderEmpty)) {
      return isVNode(content) ? cloneVNode(content, attrs) : h('div', attrs, [content])
    }
  }

  const baseProps = omit(
    {
      ...props,
      description: props.description ?? contextLocale.value.description,
      image: props.image ?? NoData,
      imageStyle: props.imageStyle ?? { height: '60px' }
    },
    slotNames
  )

  return h(Empty, { ...attrs, ...baseProps }, slots)
}
</script>
<style lang="less">
@ant-prefix: ant;
.@{ant-prefix}-empty-description {
  color: #b3b3b3;
  font-size: 14px;
}
</style>
