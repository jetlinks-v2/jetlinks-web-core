import { defineComponent, computed, h, Fragment, resolveComponent } from 'vue'
import { useRoute } from 'vue-router'
import { componentsRegistry } from '@jetlinks-web-core/utils/components-registry'
import {
  useRegistryVNodeMerge
} from '../../hooks/useRegistryComponentsMerge'

export default defineComponent({
  name: 'RegisterComponents',
  inheritAttrs: false,
  props: {
    pageCode: { type: String, default: '' },
    code: { type: String, default: 'default' },
    is: { type: [Object, String], default: '' },
    activeKey: { type: [String, Number], default: '' },
    keepInactive: { type: Boolean, default: true }
  },
  setup(props, { slots, attrs }) {
    const route = useRoute()
    const registryAttrs = computed(() => {
      const { ...restAttrs } = attrs
      return {
        ...restAttrs
      }
    })

    const wrapperAttrs = computed(() =>
      Object.fromEntries(
        Object.entries(attrs).filter(([key]) => key !== 'props')
      )
    )

    const registryItems = computed(() => {
      const items = componentsRegistry.getRegistry(
        `${props.pageCode || route.name as string}:${props.code}`
      ) ?? []
      if (props.activeKey && !props.keepInactive) {
        return items.filter(item => `${item.code}:${item.target ?? 'append'}` === String(props.activeKey))
      }
      return items
    })

    /** vnodes 派生 */
    const mergedVNodes = useRegistryVNodeMerge(
      () => (slots.default ? slots.default() : []),
      () => registryItems.value,
      () => registryAttrs.value
    )

    const renderContent = () => {
      if (!props.activeKey) return mergedVNodes.value

      if (!props.keepInactive) {
        return mergedVNodes.value.filter(node => String(node.key) === String(props.activeKey))
      }

      // 保留组件状态，仅控制显示
      return mergedVNodes.value.map(node =>
        h('div', {
          style: {
            display: node.key === props.activeKey ? '' : 'none'
          }
        }, node)
      )
    }

    return () => {
      if (!props.is) return renderContent()

      const wrapper =
        typeof props.is === 'string'
          ? resolveComponent(props.is)
          : props.is || Fragment

      return h(wrapper as any, wrapperAttrs.value, {
        default: () => renderContent()
      })
    }
  }
})
