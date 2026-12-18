import { markRaw, defineComponent, type PropType } from 'vue'

// 展开图标组件 - 使用 markRaw 避免响应式包装
export const ExpandIcon = markRaw(
  defineComponent({
    name: 'VirtualExpandIcon',
    props: {
      expanded: Boolean,
      hasChildren: Boolean,
      onExpand: Function as PropType<() => void>,
      prefixCls: {
        type: String,
        default: 'ant-table'
      }
    },
    setup(props) {
      const handleClick = (e: Event) => {
        e.stopPropagation()
        props.onExpand?.()
      }

      return () => {
        if (!props.hasChildren) {
          return <span class={`${props.prefixCls}-row-expand-icon ${props.prefixCls}-row-expand-icon-spaced`} />
        }

        return (
          <button
            type="button"
            class={[
              `${props.prefixCls}-row-expand-icon`,
              props.expanded
                ? `${props.prefixCls}-row-expand-icon-expanded`
                : `${props.prefixCls}-row-expand-icon-collapsed`
            ]}
            onClick={handleClick}
            aria-expanded={props.expanded}
          />
        )
      }
    }
  })
)
